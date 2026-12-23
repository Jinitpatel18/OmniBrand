import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace } from "@/lib/db/tenant-resolver";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import {
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";
import { MOCK_AGENT_RUNS } from "@/lib/mock-data/ai-agents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function toRunItem(row: any) {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    agentId: row.agent_id,
    agentName: row.agent_name,
    agentType: row.agent_type,
    input: row.input,
    outputSummary: row.output_summary,
    tokensUsed: row.tokens_used,
    creditsCost: row.credits_cost,
    durationMs: row.duration_ms,
    outcome: row.outcome,
    humanApprovalRequired: row.human_approval_required,
    decisionExplanation: row.decision_explanation,
    whySuggested: row.why_suggested,
    metadata: row.metadata || {},
    createdAt: row.created_at,
  };
}

function toDbRun(r: any, workspaceId: string) {
  return {
    id: r.id,
    workspace_id: workspaceId,
    agent_id: r.agentId,
    agent_name: r.agentName,
    agent_type: r.agentType,
    input: r.input,
    output_summary: r.outputSummary,
    tokens_used: r.tokensUsed,
    credits_cost: r.creditsCost,
    duration_ms: r.durationMs,
    outcome: r.outcome,
    human_approval_required: r.humanApprovalRequired,
    decision_explanation: r.decisionExplanation,
    why_suggested: r.whySuggested,
    metadata: r.metadata || {},
    created_at: r.createdAt || new Date().toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const instance = "/api/ai-agents/runs";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);

    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const supabaseAdmin = createAdminClient();
    let { data, error } = await supabaseAdmin
      .from("agent_runs")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("[RUNS_GET_ERROR]", error);
      if (process.env.NODE_ENV !== "production") data = null;
      else return serverErrorResponse(error.message, instance);
    }

    if ((!data || data.length === 0) && process.env.NODE_ENV !== "production") {
      const seedRows = MOCK_AGENT_RUNS.map((r) => toDbRun(r, workspace.id));
      const { data: inserted, error: seedErr } = await supabaseAdmin
        .from("agent_runs")
        .insert(seedRows)
        .select("*");
      if (seedErr) {
        console.warn("[RUNS_SEED_WARN]", seedErr);
        data = seedRows.map((r) => ({ ...r }));
      } else {
        data = inserted || [];
      }
    }

    const runs = (data || []).map(toRunItem);
    return NextResponse.json({ workspaceId: context.workspaceId, runs, count: runs.length });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) return unauthorizedResponse(err.message, instance);
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) return forbiddenResponse(err.message, instance);
    console.error("[RUNS_GET_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to fetch runs", instance);
  }
}
