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

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RunAgentSchema = z.object({
  agentId: z.string().min(1),
  input: z.string().min(1).max(2000),
});

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_API_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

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

export async function POST(request: NextRequest) {
  const instance = "/api/ai-agents/run";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);

    await requirePermission(context.userId, context.workspaceId, "agent:execute");

    const body = await request.json().catch(() => ({}));
    const parse = RunAgentSchema.safeParse(body);
    if (!parse.success) return badRequestResponse("Validation failed", instance);

    const { agentId, input } = parse.data;

    const supabaseAdmin = createAdminClient();

    // Load agent
    const { data: agentRow, error: agentErr } = await supabaseAdmin
      .from("agents")
      .select("*")
      .eq("id", agentId)
      .eq("workspace_id", workspace.id)
      .single();

    if (agentErr || !agentRow) {
      return notFoundResponse(`Agent '${agentId}' not found`, instance);
    }

    if (agentRow.status !== "ACTIVE") {
      return badRequestResponse("Agent is not active", instance);
    }

    const spendToday = Number(agentRow.spend_today || 0);
    const spendCap = Number(agentRow.spend_cap_daily || 0);
    if (spendToday >= spendCap) {
      return badRequestResponse("Daily spend cap reached", instance);
    }

    const startedAt = Date.now();

    // --- Content Agent Integration: Fetch Real Brand Data ---
    let brandContext = "";
    if (agentRow.type === "CONTENT_AGENT") {
      // Find the first brand in scope
      const brandSlug = agentRow.brand_scope?.[0] || "apex";
      const { data: brandData } = await supabaseAdmin
        .from("brands")
        .select("id, name, industry, description, brand_kits(*)")
        .eq("slug", brandSlug)
        .eq("workspace_id", workspace.id)
        .single();

      if (brandData) {
        const kit = (Array.isArray(brandData.brand_kits) ? brandData.brand_kits[0] : brandData.brand_kits) as any;
        brandContext = `
[BRAND_CONTEXT]
Brand Name: ${brandData.name}
Industry: ${brandData.industry}
Description: ${brandData.description}
Tone Keywords: ${kit?.tone_keywords?.join(", ") || "Professional"}
Tone Directives: ${kit?.tone_directives || "Speak with authority."}
Target Audience: ${kit?.target_audience || "Modern consumers"}
Must Include: ${kit?.must_include?.join(", ") || "N/A"}
Do Not Say: ${kit?.do_not_say?.join(", ") || "N/A"}
[/BRAND_CONTEXT]
`;
      }
    }

    // Call Gemini (or fallback)
    let outputSummary = "";
    let decisionExplanation = "";
    let whySuggested = "";
    let tokensUsed = 0;
    let creditsCost = 0;
    let outcome = "SUCCESS";
    let humanApprovalRequired = false;

    const systemPrompt = `You are ${agentRow.name}, an AI agent with role: ${agentRow.role}. Description: ${agentRow.description}. ${brandContext} Allowed channels: ${(agentRow.allowed_channels || []).join(", ")}. Respond concisely with a summary of what you did, a decision explanation, and a why-suggested rationale. Return ONLY valid JSON with keys: outputSummary (string), decisionExplanation (string), whySuggested (string), humanApprovalRequired (boolean).`;

    if (GEMINI_API_KEY && !GEMINI_API_KEY.includes("your_actual") && !GEMINI_API_KEY.includes("mock")) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        const res = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\nUser input: ${input}` }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 512, responseMimeType: "application/json" },
          }),
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            const parsed = JSON.parse(text.trim());
            outputSummary = parsed.outputSummary || `Agent ${agentRow.name} completed the task.`;
            decisionExplanation = parsed.decisionExplanation || "Generated by AI agent.";
            whySuggested = parsed.whySuggested || "AI-driven execution.";
            humanApprovalRequired = !!parsed.humanApprovalRequired;
            tokensUsed = Math.round((input.length + outputSummary.length) / 4) + 200;
            creditsCost = Math.max(5, Math.round(tokensUsed / 30));
          }
        }
      } catch (err) {
        console.warn("[AGENT_RUN_GEMINI_FAIL]", err);
      }
    }

    // Fallback if Gemini didn't produce output
    if (!outputSummary) {
      outputSummary = `${agentRow.name} processed: ${input.slice(0, 120)}`;
      decisionExplanation = `Agent executed in fallback mode for input: ${input.slice(0, 80)}.`;
      whySuggested = "Fallback execution due to AI unavailability.";
      tokensUsed = Math.round((input.length + outputSummary.length) / 4) + 100;
      creditsCost = Math.max(5, Math.round(tokensUsed / 30));
    }

    // Mode-based escalation
    if (agentRow.mode === "HUMAN_ONLY") {
      humanApprovalRequired = true;
      outcome = "ESCALATED";
    }

    const durationMs = Date.now() - startedAt;
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const runRow = {
      id: runId,
      workspace_id: workspace.id,
      agent_id: agentRow.id,
      agent_name: agentRow.name,
      agent_type: agentRow.type,
      input,
      output_summary: outputSummary,
      tokens_used: tokensUsed,
      credits_cost: creditsCost,
      duration_ms: durationMs,
      outcome,
      human_approval_required: humanApprovalRequired,
      decision_explanation: decisionExplanation,
      why_suggested: whySuggested,
      metadata: { triggeredBy: context.userId, mode: agentRow.mode },
      created_at: new Date().toISOString(),
    };

    const { data: insertedRun, error: runErr } = await supabaseAdmin
      .from("agent_runs")
      .insert(runRow)
      .select("*")
      .single();

    if (runErr) {
      console.error("[AGENT_RUN_INSERT_ERROR]", runErr);
      return serverErrorResponse(runErr.message, instance);
    }

    // Update agent stats
    const newSpend = spendToday + creditsCost;
    const newRuns = Number(agentRow.runs_today || 0) + 1;
    const newSuccessRate =
      outcome === "SUCCESS" || outcome === "ESCALATED"
        ? Number(agentRow.success_rate || 99)
        : Math.max(0, Number(agentRow.success_rate || 99) - 0.5);

    await supabaseAdmin
      .from("agents")
      .update({
        spend_today: newSpend,
        runs_today: newRuns,
        last_run_at: new Date().toISOString(),
        success_rate: newSuccessRate,
        updated_at: new Date().toISOString(),
      })
      .eq("id", agentId)
      .eq("workspace_id", workspace.id);

    // If human approval required, create escalation
    if (humanApprovalRequired) {
      const escId = `esc-${Date.now()}`;
      await supabaseAdmin.from("agent_escalations").insert({
        id: escId,
        workspace_id: workspace.id,
        agent_id: agentRow.id,
        agent_name: agentRow.name,
        agent_type: agentRow.type,
        run_id: runId,
        title: `${agentRow.name} requires human approval`,
        context: `Agent executed with input: ${input.slice(0, 200)}`,
        proposed_action: outputSummary,
        reason: agentRow.mode === "HUMAN_ONLY"
          ? "Agent is in HUMAN_ONLY mode: all actions require human sign-off."
          : "Agent flagged this run for human review.",
        status: "PENDING",
        sla_deadline: new Date(Date.now() + 1000 * 60 * 60).toISOString(),
        sla_minutes_remaining: 60,
        created_at: new Date().toISOString(),
      });
    }

    const run = toRunItem(insertedRun);
    return NextResponse.json({ success: true, run, agentId }, { status: 201 });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) return unauthorizedResponse(err.message, instance);
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) return forbiddenResponse(err.message, instance);
    console.error("[AGENT_RUN_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to run agent", instance);
  }
}
