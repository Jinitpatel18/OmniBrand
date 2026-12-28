import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  checkOrRegisterIdempotencyKey,
  updateIdempotencyRecord,
  releaseIdempotencyKey,
} from "@/lib/queue/idempotency";
import { publishingQueue, PublishJobPayload } from "@/lib/queue/publishing-queue";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { evaluateDispatchPolicy } from "@/lib/policies/dispatch-policy";
import { recordApiRequest, recordPublishLatency } from "@/lib/observability/metrics";
import {
  problemResponse,
  unauthorizedResponse,
  forbiddenResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PublishRequestSchema = z.object({
  idempotencyKey: z.string().min(1, "Header or payload 'idempotencyKey' is strictly required on every publish job."),
  campaignId: z.string().default("cmp-01"),
  contentItemId: z.string().default("cnt-01"),
  channels: z.array(z.string()).min(1, "At least one target channel is required"),
  caption: z.string().default("OmniBrand test publish"),
  mediaUrls: z.array(z.string()).default([]),
  hasExplicitConsent: z.boolean().default(true),
  isWithin24hWindow: z.boolean().default(true),
  isTemplateApproved: z.boolean().default(true),
  // Optional ISO-8601 datetime. Future => job is persisted as QUEUED and
  // executed by the Docker worker (scripts/worker.ts) when due.
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  targetAccountIds: z.record(z.string()).optional(),
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const instance = "/api/publish";
  try {
    // 1. Resolve & enforce verified tenant context
    const context = await resolveRequestContext(req);

    // 2. RBAC permission check: strictly requires "campaign:publish"
    await requirePermission(context.userId, context.workspaceId, "campaign:publish");

    // 3. Parse & validate request payload
    const rawBody = await req.json().catch(() => ({}));
    const idempotencyHeader = req.headers.get("idempotency-key") || req.headers.get("x-idempotency-key");
    const payloadWithIdemp = {
      ...rawBody,
      idempotencyKey: rawBody.idempotencyKey || idempotencyHeader,
    };

    const parseResult = PublishRequestSchema.safeParse(payloadWithIdemp);
    if (!parseResult.success) {
      return badRequestResponse(
        parseResult.error.errors[0]?.message || "Validation failed on publish request",
        instance
      );
    }

    const {
      idempotencyKey,
      campaignId,
      contentItemId,
      channels,
      caption,
      mediaUrls,
      hasExplicitConsent,
      isWithin24hWindow,
      isTemplateApproved,
      scheduledAt,
      targetAccountIds,
    } = parseResult.data;

    // 4. Check or register idempotency key (Atomic Deduplication)
    const { isDuplicate, record } = checkOrRegisterIdempotencyKey(
      idempotencyKey,
      context.workspaceId,
      () => `pub-job-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
    );

    if (isDuplicate) {
      // DUPLICATE DETECTED: Return existing job immediately, DO NOT CREATE A SECOND JOB
      return NextResponse.json({
        success: true,
        isDuplicate: true,
        jobId: record.jobId,
        status: record.status,
        message: `Idempotency key '${idempotencyKey}' already received. Returning existing job without re-enqueuing.`,
        duplicateAttempts: record.duplicateAttemptsCount,
      });
    }

    // 5. Evaluate Regulatory & Channel Dispatch Policy Gate
    for (const channel of channels) {
      const policyResult = evaluateDispatchPolicy({
        channel,
        hasExplicitConsent,
        isWithin24hWindow,
        isTemplateApproved,
      });

      if (!policyResult.allowed) {
        releaseIdempotencyKey(idempotencyKey, context.workspaceId);
        return problemResponse(
          422,
          "Policy Gate Violation",
          policyResult.reason || `Dispatch to ${channel} violates compliance policy`,
          instance
        );
      }
    }

    const scheduledWhen = scheduledAt ? new Date(scheduledAt) : null;
    if (scheduledWhen && scheduledWhen.getTime() <= Date.now()) {
      releaseIdempotencyKey(idempotencyKey, context.workspaceId);
      return badRequestResponse(
        "scheduledAt must be a future date and time. Use immediate mode (omit scheduledAt) to publish right now.",
        instance
      );
    }
    const isFutureSchedule = Boolean(scheduledWhen && scheduledWhen.getTime() > Date.now());
    const isUuidWorkspace = UUID_RE.test(context.workspaceId);

    // 5b. SCHEDULED path: persist a QUEUED publish_jobs row and let the
    // Docker worker (scripts/worker.ts) execute it when due. The DB row
    // (unique workspace+idempotency_key) is the dedupe guarantee.
    if (isFutureSchedule) {
      if (!isUuidWorkspace) {
        releaseIdempotencyKey(idempotencyKey, context.workspaceId);
        return badRequestResponse(
          "Scheduling requires a database-backed workspace (UUID workspaceId). Sign in with a real account, then schedule.",
          instance
        );
      }
      try {
        const supabaseAdmin = createAdminClient();
        const { data: existing } = await supabaseAdmin
          .from("publish_jobs")
          .select("id")
          .eq("workspace_id", context.workspaceId)
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();

        if (existing) {
          return NextResponse.json({
            success: true,
            isDuplicate: true,
            status: "SCHEDULED",
            message: `Idempotency key '${idempotencyKey}' already scheduled for this workspace.`,
          });
        }

        const { data: row, error: insErr } = await supabaseAdmin
          .from("publish_jobs")
          .insert({
            workspace_id: context.workspaceId,
            campaign_id: UUID_RE.test(campaignId) ? campaignId : null,
            idempotency_key: idempotencyKey,
            overall_status: "QUEUED",
            channels,
            caption,
            media_urls: mediaUrls,
            channel_results: [],
            attempts: 0,
            max_attempts: 5,
            scheduled_at: scheduledWhen?.toISOString() || new Date().toISOString(),
          })
          .select("id")
          .single();

        if (insErr || !row) {
          throw new Error(insErr?.message || "Failed to insert scheduled publish_job");
        }
        updateIdempotencyRecord(idempotencyKey, context.workspaceId, { status: "SCHEDULED", resultPayload: { jobId: row.id } });
        await writeAuditLog({
          workspaceId: context.workspaceId,
          actorId: context.userId,
          action: "CAMPAIGN_CONTENT_SCHEDULED",
          entityType: "PublishJob",
          entityId: row.id,
          metadata: { idempotencyKey, channels, scheduledAt: scheduledWhen?.toISOString() },
          ipAddress: context.ipAddress,
        }).catch(() => undefined);
        return NextResponse.json(
          { success: true, jobId: row.id, status: "SCHEDULED", scheduledAt: scheduledWhen?.toISOString(), channels },
          { status: 202 }
        );
      } catch (dbErr: any) {
        throw dbErr;
      }
    }

    // 6. Enqueue in BullMQ-compatible publish queue (immediate path)
    const payload: PublishJobPayload = {
      campaignId,
      contentItemId,
      channels,
      caption,
      mediaUrls,
      targetAccountIds,
    };

    // 6b. Persist durable row first (PROCESSING) so restarts/audits see it.
    let dbJobId: string | null = null;
    if (isUuidWorkspace) {
      try {
        const supabaseAdmin = createAdminClient();
        const { data: existing } = await supabaseAdmin
          .from("publish_jobs")
          .select("id")
          .eq("workspace_id", context.workspaceId)
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();

        if (existing) {
          return NextResponse.json({
            success: true,
            isDuplicate: true,
            status: "PROCESSING",
            message: `Idempotency key '${idempotencyKey}' already exists for this workspace.`,
          });
        }

        const { data: row, error: insErr } = await supabaseAdmin
          .from("publish_jobs")
          .insert({
            workspace_id: context.workspaceId,
            campaign_id: UUID_RE.test(campaignId) ? campaignId : null,
            idempotency_key: idempotencyKey,
            overall_status: "PROCESSING",
            channels,
            caption,
            media_urls: mediaUrls,
            channel_results: [],
            attempts: 0,
            max_attempts: 5,
          })
          .select("id")
          .single();
        if (!insErr && row) dbJobId = row.id;
      } catch (dbErr: any) {
        console.warn("[PUBLISH_JOB_DB_CREATE_WARN]", dbErr);
      }
    }

    const job = publishingQueue.enqueue("publish", context.workspaceId, payload, idempotencyKey, record.jobId);
    updateIdempotencyRecord(idempotencyKey, context.workspaceId, { status: "PROCESSING" });

    // 7. Execute publish with granular channel failure resilience
    const pubStart = Date.now();
    const result = await publishingQueue.processPublishJob(job.id);
    recordPublishLatency(Date.now() - pubStart);
    recordApiRequest(result.overallStatus === "FAILED" || result.overallStatus === "DLQ");
    updateIdempotencyRecord(idempotencyKey, context.workspaceId, {
      status: result.overallStatus === "PUBLISHED" ? "COMPLETED" : "PROCESSING",
      resultPayload: result,
    });

    // 7b. Update the durable publish_jobs row with the outcome
    if (dbJobId) {
      try {
        const supabaseAdmin = createAdminClient();
        await supabaseAdmin
          .from("publish_jobs")
          .update({
            overall_status: result.overallStatus,
            channel_results: result.channelResults,
            attempts: job.attempts,
            max_attempts: job.maxAttempts,
            error_message:
              result.channelResults.map((r) => r.errorMessage).filter(Boolean).join("; ") || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", dbJobId);
      } catch (dbErr) {
        console.warn("[PUBLISH_JOB_DB_PERSIST_WARN]", dbErr);
      }
    }

    // 8. Mandatory Audit Log entry
    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "CAMPAIGN_CONTENT_PUBLISHED",
      entityType: "PublishJob",
      entityId: job.id,
      metadata: {
        idempotencyKey,
        channels,
        overallStatus: result.overallStatus,
        successfulChannels: result.channelResults.filter((r) => r.status === "PUBLISHED").map((r) => r.channel),
        failedChannels: result.channelResults.filter((r) => r.status === "FAILED").map((r) => ({
          channel: r.channel,
          errorCode: r.errorCode,
          errorMessage: r.errorMessage,
        })),
      },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({
      success: true,
      jobId: job.id,
      idempotencyKey,
      overallStatus: result.overallStatus,
      channelResults: result.channelResults,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError || error.statusCode === 401) {
      return unauthorizedResponse(error.message, instance);
    }
    if (error instanceof ForbiddenError || error instanceof TenantContextError || error.statusCode === 403) {
      return forbiddenResponse(error.message, instance);
    }
    console.error("[PUBLISH_API_ERROR]", error);
    return serverErrorResponse(error.message || "Internal server error processing publish job", instance);
  }
}
