import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace } from "@/lib/db/tenant-resolver";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import {
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";
import { MOCK_ESCALATIONS } from "@/lib/mock-data/ai-agents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function toEscalationItem(row: any) {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    agentId: row.agent_id,
    agentName: row.agent_name,
    agentType: row.agent_type,
    runId: row.run_id,
    title: row.title,
    context: row.context,
    proposedAction: row.proposed_action,
    reason: row.reason,
    status: row.status,
    slaDeadline: row.sla_deadline,
    slaMinutesRemaining: row.sla_minutes_remaining,
    resolvedByUserId: row.resolved_by_user_id,
    resolvedByName: row.resolved_by_name,
    resolvedAt: row.resolved_at,
    rejectionReason: row.rejection_reason,
    editedAction: row.edited_action,
    createdAt: row.created_at,
  };
}

function toDbEscalation(e: any, workspaceId: string) {
  return {
    id: e.id,
    workspace_id: workspaceId,
    agent_id: e.agentId,
    agent_name: e.agentName,
    agent_type: e.agentType,
    run_id: e.runId || null,
    title: e.title,
    context: e.context,
    proposed_action: e.proposedAction,
    reason: e.reason,
    status: e.status,
    sla_deadline: e.slaDeadline,
    sla_minutes_remaining: e.slaMinutesRemaining,
    resolved_by_user_id: e.resolvedByUserId || null,
    resolved_by_name: e.resolvedByName || null,
    resolved_at: e.resolvedAt || null,
    rejection_reason: e.rejectionReason || null,
    edited_action: e.editedAction || null,
    created_at: e.createdAt || new Date().toISOString(),
  };
}

const CreateEscalationSchema = z.object({
  id: z.string().optional(),
  agentId: z.string().min(1),
  agentName: z.string().min(1),
  agentType: z.string().min(1),
  runId: z.string().optional(),
  title: z.string().min(1),
  context: z.string().min(1),
  proposedAction: z.string().min(1),
  reason: z.string().min(1),
  status: z.string().default("PENDING"),
  slaDeadline: z.string(),
  slaMinutesRemaining: z.coerce.number().default(0),
});

const UpdateEscalationSchema = z.object({
  id: z.string().min(1),
  status: z.string().optional(),
  resolvedByUserId: z.string().optional(),
  resolvedByName: z.string().optional(),
  resolvedAt: z.string().optional(),
  rejectionReason: z.string().optional(),
  editedAction: z.string().optional(),
  slaMinutesRemaining: z.coerce.number().optional(),
});

export async function GET(request: NextRequest) {
  const instance = "/api/ai-agents/escalations";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);

    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const supabaseAdmin = createAdminClient();
    let { data, error } = await supabaseAdmin
      .from("agent_escalations")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[ESCALATIONS_GET_ERROR]", error);
      if (process.env.NODE_ENV !== "production") data = null;
      else return serverErrorResponse(error.message, instance);
    }

    if ((!data || data.length === 0) && process.env.NODE_ENV !== "production") {
      const seedRows = MOCK_ESCALATIONS.map((e) => toDbEscalation(e, workspace.id));
      const { data: inserted, error: seedErr } = await supabaseAdmin
        .from("agent_escalations")
        .insert(seedRows)
        .select("*");
      if (seedErr) {
        console.warn("[ESCALATIONS_SEED_WARN]", seedErr);
        data = seedRows.map((r) => ({ ...r }));
      } else {
        data = inserted || [];
      }
    }

    const escalations = (data || []).map(toEscalationItem);
    return NextResponse.json({ workspaceId: context.workspaceId, escalations, count: escalations.length });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) return unauthorizedResponse(err.message, instance);
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) return forbiddenResponse(err.message, instance);
    console.error("[ESCALATIONS_GET_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to fetch escalations", instance);
  }
}

export async function POST(request: NextRequest) {
  const instance = "/api/ai-agents/escalations";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);

    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    const body = await request.json().catch(() => ({}));
    const parse = CreateEscalationSchema.safeParse(body);
    if (!parse.success) return badRequestResponse("Validation failed", instance);

    const v = parse.data;
    const supabaseAdmin = createAdminClient();
    const payload = toDbEscalation(
      {
        id: v.id || `esc-${Date.now()}`,
        agentId: v.agentId,
        agentName: v.agentName,
        agentType: v.agentType,
        runId: v.runId,
        title: v.title,
        context: v.context,
        proposedAction: v.proposedAction,
        reason: v.reason,
        status: v.status,
        slaDeadline: v.slaDeadline,
        slaMinutesRemaining: v.slaMinutesRemaining,
        createdAt: new Date().toISOString(),
      },
      workspace.id
    );

    const { data, error } = await supabaseAdmin
      .from("agent_escalations")
      .insert(payload)
      .select("*")
      .single();

    if (error) {
      console.error("[ESCALATIONS_POST_ERROR]", error);
      return serverErrorResponse(error.message, instance);
    }
    return NextResponse.json({ success: true, escalation: toEscalationItem(data) }, { status: 201 });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) return unauthorizedResponse(err.message, instance);
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) return forbiddenResponse(err.message, instance);
    console.error("[ESCALATIONS_POST_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to create escalation", instance);
  }
}

export async function PATCH(request: NextRequest) {
  const instance = "/api/ai-agents/escalations";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);

    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    const body = await request.json().catch(() => ({}));
    const parse = UpdateEscalationSchema.safeParse(body);
    if (!parse.success) return badRequestResponse("Validation failed", instance);

    const v = parse.data;
    const supabaseAdmin = createAdminClient();
    const update: any = {};
    if (v.status !== undefined) update.status = v.status;
    if (v.resolvedByUserId !== undefined) update.resolved_by_user_id = v.resolvedByUserId;
    if (v.resolvedByName !== undefined) update.resolved_by_name = v.resolvedByName;
    if (v.resolvedAt !== undefined) update.resolved_at = v.resolvedAt;
    if (v.rejectionReason !== undefined) update.rejection_reason = v.rejectionReason;
    if (v.editedAction !== undefined) update.edited_action = v.editedAction;
    if (v.slaMinutesRemaining !== undefined) update.sla_minutes_remaining = v.slaMinutesRemaining;

    const { data, error } = await supabaseAdmin
      .from("agent_escalations")
      .update(update)
      .eq("id", v.id)
      .eq("workspace_id", workspace.id)
      .select("*")
      .single();

    if (error) {
      console.error("[ESCALATIONS_PATCH_ERROR]", error);
      return serverErrorResponse(error.message, instance);
    }
    return NextResponse.json({ success: true, escalation: toEscalationItem(data) });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) return unauthorizedResponse(err.message, instance);
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) return forbiddenResponse(err.message, instance);
    console.error("[ESCALATIONS_PATCH_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to update escalation", instance);
  }
}
