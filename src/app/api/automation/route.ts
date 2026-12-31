import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace, UUID_REGEX } from "@/lib/db/tenant-resolver";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  badRequestResponse,
  forbiddenResponse,
  notFoundResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UpsertJourneySchema = z.object({
  id: z.string().optional(),
  brandId: z.string().optional(),
  name: z.string().min(1, "Journey name is required"),
  description: z.string().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ACTIVE", "PAUSED"]).default("DRAFT"),
  triggerType: z.string().default("WEBSITE_ENQUIRY"),
  canvasNodes: z.array(z.any()).optional().default([]),
  canvasEdges: z.array(z.any()).optional().default([]),
});

function mapDbJourney(row: any, brandName = "Brand") {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    brandId: row.brand_id || "",
    brandName,
    name: row.name,
    description: row.description || "",
    status: row.status || "DRAFT",
    version: 1,
    triggerType: row.trigger_type || "WEBSITE_ENQUIRY",
    enrolledCount: 0,
    completedCount: 0,
    conversionRate: 0,
    canvasData: {
      nodes: Array.isArray(row.canvas_nodes) ? row.canvas_nodes : [],
      edges: Array.isArray(row.canvas_edges) ? row.canvas_edges : [],
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAuditToEventLog(row: any, idx: number) {
  return {
    id: row.id || `evt-db-${idx}`,
    workspaceId: row.workspace_id,
    eventType: row.action || "WORKSPACE_EVENT",
    source: row.entity_type || "SYSTEM",
    status: "PROCESSED" as const,
    contactName: row.entity_id || "Workspace",
    journeyName: row.action || "Audit Event",
    message: JSON.stringify(row.metadata || {}).slice(0, 140),
    timestamp: row.created_at || new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const instance = "/api/automation";
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const supabaseAdmin = createAdminClient();
    const [journeysRes, logsRes, brandsRes] = await Promise.all([
      supabaseAdmin
        .from("journeys")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("updated_at", { ascending: false }),
      supabaseAdmin
        .from("audit_logs")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(25),
      supabaseAdmin
        .from("brands")
        .select("id, name")
        .eq("workspace_id", workspace.id),
    ]);

    const brandMap = new Map<string, string>(
      (brandsRes.data || []).map((b: any) => [b.id, b.name])
    );

    const journeys = (journeysRes.data || []).map((j: any) =>
      mapDbJourney(j, brandMap.get(j.brand_id) || "Brand")
    );
    const eventLogs = (logsRes.data || []).map(mapAuditToEventLog);

    return NextResponse.json({
      success: true,
      journeys,
      eventLogs,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to fetch automation data", instance);
  }
}

export async function POST(req: NextRequest) {
  const instance = "/api/automation";
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    const parsed = UpsertJourneySchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return badRequestResponse(parsed.error.errors[0]?.message || "Validation failed", instance);
    }

    const d = parsed.data;
    const supabaseAdmin = createAdminClient();
    const nowIso = new Date().toISOString();

    const payload: Record<string, unknown> = {
      workspace_id: workspace.id,
      brand_id: d.brandId && UUID_REGEX.test(d.brandId) ? d.brandId : null,
      name: d.name,
      description: d.description || "",
      status: d.status,
      trigger_type: d.triggerType,
      canvas_nodes: d.canvasNodes,
      canvas_edges: d.canvasEdges,
      updated_at: nowIso,
    };

    let saved: any;
    if (d.id && UUID_REGEX.test(d.id)) {
      const { data, error } = await supabaseAdmin
        .from("journeys")
        .update(payload)
        .eq("id", d.id)
        .eq("workspace_id", workspace.id)
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message || "Failed to update journey");
      saved = data;
    } else {
      const { data, error } = await supabaseAdmin
        .from("journeys")
        .insert({ ...payload, created_at: nowIso })
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message || "Failed to create journey");
      saved = data;
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: d.status === "PUBLISHED" || d.status === "ACTIVE" ? "JOURNEY_PUBLISHED" : "JOURNEY_SAVED",
      entityType: "Journey",
      entityId: saved.id,
      metadata: { name: saved.name, status: saved.status, triggerType: saved.trigger_type },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({ success: true, journey: mapDbJourney(saved) }, { status: 201 });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to save journey", instance);
  }
}

export async function DELETE(req: NextRequest) {
  const instance = "/api/automation";
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    const id = new URL(req.url).searchParams.get("id") || "";
    if (!UUID_REGEX.test(id)) {
      return badRequestResponse("Valid journey UUID 'id' is required", instance);
    }

    const supabaseAdmin = createAdminClient();
    const { error } = await supabaseAdmin
      .from("journeys")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspace.id);

    if (error) {
      return serverErrorResponse(error.message || "Failed to delete journey", instance);
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "JOURNEY_DELETED",
      entityType: "Journey",
      entityId: id,
      metadata: { deletedId: id },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to delete journey", instance);
  }
}
