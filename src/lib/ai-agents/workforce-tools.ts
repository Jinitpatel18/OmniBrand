import { createAdminClient } from "@/lib/supabase/admin";
import { runLiveGeoAudit, runLiveSiteAudit } from "@/lib/seo/live-auditor";

export interface AgentToolExecutionResult {
  toolsUsed: string[];
  contextBlock: string;
  suggestEscalation: boolean;
  escalationReason?: string;
}

function extractUrlFromText(text: string): string | null {
  const match = /https?:\/\/[^\s"'<>]+/i.exec(text || "");
  return match ? match[0] : null;
}

/**
 * Executes real workspace tools for an AI Agent before LLM synthesis so every
 * agent operates on live Supabase + domain telemetry instead of static prompts.
 */
export async function executeAgentTools(args: {
  agentType: string;
  workspaceId: string;
  brandScope?: string[];
  input: string;
}): Promise<AgentToolExecutionResult> {
  const supabaseAdmin = createAdminClient();
  const toolsUsed: string[] = [];
  const contextSections: string[] = [];
  let suggestEscalation = false;
  let escalationReason: string | undefined;

  // 1. Always load active Brand + BrandKit + Knowledge Base context
  let brandWebsite: string | null = null;
  let brandName = "OmniBrand Workspace";
  let brandIndustry = "Digital Marketing";

  try {
    const scopeId = args.brandScope?.[0];
    let brandQuery = supabaseAdmin
      .from("brands")
      .select("id, name, slug, industry, description, website, brand_kits(*)")
      .eq("workspace_id", args.workspaceId)
      .limit(1);

    if (scopeId && /^[0-9a-f-]{36}$/i.test(scopeId)) {
      brandQuery = brandQuery.eq("id", scopeId);
    } else if (scopeId) {
      brandQuery = brandQuery.eq("slug", scopeId);
    }

    const { data: brands } = await brandQuery;
    const brandData = brands?.[0];
    if (brandData) {
      brandName = brandData.name || brandName;
      brandIndustry = brandData.industry || brandIndustry;
      brandWebsite = brandData.website || null;
      const kit = (
        Array.isArray(brandData.brand_kits) ? brandData.brand_kits[0] : brandData.brand_kits
      ) as any;

      const { data: kbItems } = await supabaseAdmin
        .from("brand_knowledge_items")
        .select("title, content")
        .eq("brand_id", brandData.id)
        .limit(5);

      toolsUsed.push("BRAND_KNOWLEDGE_BASE");
      contextSections.push(
        `[TOOL_OUTPUT: BRAND_KNOWLEDGE_BASE]
Brand: ${brandName} (${brandIndustry})
Website: ${brandWebsite || "Not set"}
Description: ${brandData.description || "N/A"}
Tone Keywords: ${kit?.tone_keywords?.join(", ") || "Professional"}
Tone Directives: ${kit?.tone_directives || "Authoritative & clear"}
Must Include: ${kit?.must_include?.join(", ") || "N/A"}
Do Not Say: ${kit?.do_not_say?.join(", ") || "N/A"}
Knowledge Docs: ${(kbItems || []).map((k: any) => `${k.title}: ${String(k.content || "").slice(0, 180)}`).join(" | ") || "None"}`
      );
    }
  } catch {
    // Non-fatal; proceed with remaining tools
  }

  // 2. SEO & GEO Watchdog Tool (live crawl + GEO check)
  if (args.agentType === "SEO_AGENT") {
    const targetUrl = extractUrlFromText(args.input) || brandWebsite;
    if (targetUrl) {
      try {
        const [siteAudit, geoAudit] = await Promise.all([
          runLiveSiteAudit(targetUrl),
          runLiveGeoAudit({ url: targetUrl, brandName, industry: brandIndustry }),
        ]);
        toolsUsed.push("LIVE_SEO_CRAWLER", "LIVE_GEO_AUDITOR");
        const topIssues = siteAudit.issues
          .slice(0, 5)
          .map((i) => `[${i.severity}] ${i.title}`)
          .join("; ");

        contextSections.push(
          `[TOOL_OUTPUT: LIVE_SEO_GEO_AUDIT]
Audited URL: ${siteAudit.finalUrl} (HTTP ${siteAudit.httpStatus}, TTFB ${siteAudit.coreWebVitals.ttfbMs}ms)
Technical Site Health Score: ${siteAudit.healthScore}/100 (${siteAudit.issues.length} issues)
Top Technical Issues: ${topIssues || "None"}
GEO / AEO Readiness Score: ${geoAudit.readinessScore}/100
Detected JSON-LD Schemas: ${geoAudit.detectedSchemas.join(", ") || "None"}
/llms.txt Present: ${siteAudit.signals.hasLlmsTxt ? "Yes" : "No"}`
        );

        const hasCritical = siteAudit.issues.some((i) => i.severity === "CRITICAL");
        if (hasCritical || siteAudit.healthScore < 65 || geoAudit.readinessScore < 65) {
          suggestEscalation = true;
          escalationReason = `Live SEO/GEO Watchdog detected actionable gaps (Site Health ${siteAudit.healthScore}/100, GEO ${geoAudit.readinessScore}/100) requiring engineering/content review.`;
        }
      } catch (err: any) {
        toolsUsed.push("LIVE_SEO_CRAWLER");
        contextSections.push(`[TOOL_OUTPUT: LIVE_SEO_GEO_AUDIT_ERROR]\n${err?.message || "Crawl failed"}`);
      }
    }
  }

  // 3. Campaign, Publishing & Analytics Telemetry Tool
  if (
    args.agentType === "PUBLISHING_AGENT" ||
    args.agentType === "CAMPAIGN_AGENT" ||
    args.agentType === "ANALYTICS_AGENT"
  ) {
    try {
      const [{ data: campaigns }, { data: jobs }] = await Promise.all([
        supabaseAdmin
          .from("campaigns")
          .select("id, name, status, budget, spend, channels, created_at")
          .eq("workspace_id", args.workspaceId)
          .order("created_at", { ascending: false })
          .limit(10),
        supabaseAdmin
          .from("publish_jobs")
          .select("id, overall_status, channels, scheduled_at")
          .eq("workspace_id", args.workspaceId)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      toolsUsed.push("CAMPAIGN_QUEUE_TELEMETRY");
      const jobList = jobs || [];
      const published = jobList.filter((j: any) => j.overall_status === "PUBLISHED").length;
      const queued = jobList.filter((j: any) => j.overall_status === "QUEUED").length;
      const failed = jobList.filter((j: any) => j.overall_status === "FAILED" || j.overall_status === "DLQ").length;

      contextSections.push(
        `[TOOL_OUTPUT: CAMPAIGN_QUEUE_TELEMETRY]
Recent Campaigns (${(campaigns || []).length}): ${(campaigns || []).slice(0, 5).map((c: any) => `${c.name} [${c.status}]`).join(", ") || "None"}
Publish Queue Snapshot (last 20): ${published} Published, ${queued} Queued, ${failed} Failed/DLQ.`
      );
      if (failed > 0) {
        suggestEscalation = true;
        escalationReason = `Detected ${failed} failed/DLQ publish job(s) requiring retry or token verification.`;
      }
    } catch {
      // ignore
    }
  }

  // 4. Social Engagement, WhatsApp & CRM Lead Tool
  if (
    args.agentType === "ENGAGEMENT_AGENT" ||
    args.agentType === "LEAD_AGENT" ||
    args.agentType === "WHATSAPP_AGENT"
  ) {
    try {
      const [{ data: accounts }, { count: leadsCount }] = await Promise.all([
        supabaseAdmin
          .from("social_accounts")
          .select("platform, page_name, username, status")
          .eq("workspace_id", args.workspaceId)
          .eq("status", "CONNECTED"),
        supabaseAdmin
          .from("leads")
          .select("id", { count: "exact", head: true })
          .eq("workspace_id", args.workspaceId),
      ]);

      toolsUsed.push("SOCIAL_AND_CRM_STATE");
      contextSections.push(
        `[TOOL_OUTPUT: SOCIAL_AND_CRM_STATE]
Connected Channels (${(accounts || []).length}): ${(accounts || []).map((a: any) => `${a.platform}:${a.page_name || a.username || "Connected"}`).join(", ") || "None"}
CRM Leads in Workspace: ${leadsCount ?? 0}`
      );
    } catch {
      // ignore
    }
  }

  return {
    toolsUsed,
    contextBlock: contextSections.join("\n\n"),
    suggestEscalation,
    escalationReason,
  };
}
