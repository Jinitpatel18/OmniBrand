import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace, UUID_REGEX } from "@/lib/db/tenant-resolver";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import {
  problemResponse,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";
import { MOCK_AGENTS } from "@/lib/mock-data/ai-agents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function toAgentItem(row: any): any {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    type: row.type,
    name: row.name,
    role: row.role,
    description: row.description,
    mode: row.mode,
    status: row.status,
    spendCapDaily: row.spend_cap_daily,
    spendToday: row.spend_today,
    runsToday: row.runs_today,
    successRate: row.success_rate,
    lastRunAt: row.last_run_at,
    allowedChannels: row.allowed_channels || [],
    escalationRules: row.escalation_rules || [],
    guardrails: row.guardrails || [],
    brandScope: row.brand_scope || [],
    iconName: row.icon_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbAgent(a: any, workspaceId: string) {
  return {
    id: a.id,
    workspace_id: workspaceId,
    type: a.type,
    name: a.name,
    role: a.role,
    description: a.description,
    mode: a.mode,
    status: a.status,
    spend_cap_daily: a.spendCapDaily,
    spend_today: a.spendToday,
    runs_today: a.runsToday,
    success_rate: a.successRate,
    last_run_at: a.lastRunAt || null,
    allowed_channels: a.allowedChannels || [],
    escalation_rules: a.escalationRules || [],
    guardrails: a.guardrails || [],
    brand_scope: a.brandScope || [],
    icon_name: a.iconName,
    created_at: a.createdAt || new Date().toISOString(),
    updated_at: a.updatedAt || new Date().toISOString(),
  };
}

const UpdateAgentSchema = z.object({
  id: z.string().min(1),
  mode: z.string().optional(),
  status: z.string().optional(),
  spendCapDaily: z.coerce.number().optional(),
  spendToday: z.coerce.number().optional(),
  runsToday: z.coerce.number().optional(),
  successRate: z.coerce.number().optional(),
  lastRunAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const instance = "/api/ai-agents";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);

    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const supabaseAdmin = createAdminClient();
    let { data, error } = await supabaseAdmin
      .from("agents")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("[AGENTS_GET_ERROR]", error);
      if (process.env.NODE_ENV !== "production") {
        data = null;
      } else {
        return serverErrorResponse(error.message, instance);
      }
    }

    // Auto-provision the 9 specialized agents when a workspace has none yet (dev + production)
    if (!data || data.length === 0) {
      const wsSuffix = workspace.id.slice(0, 8);
      const seedRows = MOCK_AGENTS.map((a) => ({
        ...toDbAgent(
          {
            ...a,
            id: `${a.id}-${wsSuffix}`,
            brandScope: [],
            spendToday: 0,
            runsToday: 0,
            lastRunAt: undefined,
          },
          workspace.id
        ),
      }));
      const { data: inserted, error: seedErr } = await supabaseAdmin
        .from("agents")
        .upsert(seedRows, { onConflict: "id" })
        .select("*");
      if (seedErr) {
        console.warn("[AGENTS_SEED_WARN]", seedErr);
        data = seedRows.map((r) => ({ ...r }));
      } else {
        data = inserted || [];
      }
    }

    const agents = (data || []).map(toAgentItem);
    return NextResponse.json({ workspaceId: context.workspaceId, agents, count: agents.length });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) return unauthorizedResponse(err.message, instance);
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) return forbiddenResponse(err.message, instance);
    console.error("[AGENTS_GET_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to fetch agents", instance);
  }
}

export async function PATCH(request: NextRequest) {
  const instance = "/api/ai-agents";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);

    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    const body = await request.json().catch(() => ({}));
    const parse = UpdateAgentSchema.safeParse(body);
    if (!parse.success) return badRequestResponse("Validation failed", instance);

    const v = parse.data;
    const supabaseAdmin = createAdminClient();
    const update: any = { updated_at: new Date().toISOString() };
    if (v.mode !== undefined) update.mode = v.mode;
    if (v.status !== undefined) update.status = v.status;
    if (v.spendCapDaily !== undefined) update.spend_cap_daily = v.spendCapDaily;
    if (v.spendToday !== undefined) update.spend_today = v.spendToday;
    if (v.runsToday !== undefined) update.runs_today = v.runsToday;
    if (v.successRate !== undefined) update.success_rate = v.successRate;
    if (v.lastRunAt !== undefined) update.last_run_at = v.lastRunAt;
    if (v.updatedAt !== undefined) update.updated_at = v.updatedAt;

    const { data, error } = await supabaseAdmin
      .from("agents")
      .update(update)
      .eq("id", v.id)
      .eq("workspace_id", workspace.id)
      .select("*")
      .single();

    if (error) {
      console.error("[AGENTS_PATCH_ERROR]", error);
      return serverErrorResponse(error.message, instance);
    }
    return NextResponse.json({ success: true, agent: toAgentItem(data) });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) return unauthorizedResponse(err.message, instance);
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) return forbiddenResponse(err.message, instance);
    console.error("[AGENTS_PATCH_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to update agent", instance);
  }
}
