# OmniBrand OS: AI Agent Library & Development Roadmap

This document outlines the complete AI Agent library, technical architecture, and the roadmap for integrating real-world data into these agents.

---

## 1. Full Agent Library

| Agent Name | Type | Description | Primary Goal |
| :--- | :--- | :--- | :--- |
| **Content Agent** | `CONTENT_AGENT` | Generates cross-platform social copy, hashtags, and visual direction. | High-quality creative scaling. |
| **Brand Guardian** | `BRAND_GUARDIAN` | Audits assets/copy for brand tone, regulatory compliance, and banned words. | Brand safety & governance. |
| **Publishing Agent** | `PUBLISHING_AGENT` | Schedules and queues posts based on engagement heatmaps. | Optimal audience reach. |
| **Engagement Agent** | `ENGAGEMENT_AGENT` | Monitors social mentions and drafts on-brand replies. | Community retention. |
| **WhatsApp Agent** | `WHATSAPP_AGENT` | Manages 24/7 client conversational flows on WhatsApp/SMS. | Conversational commerce. |
| **Lead Agent** | `LEAD_AGENT` | Enriches leads, calculates propensity, and routes prospects. | Sales pipeline acceleration. |
| **SEO Agent** | `SEO_AGENT` | Audits SERP/GEO readiness and generates structured schema. | Search visibility (AEO). |
| **Analytics Agent** | `ANALYTICS_AGENT` | Translates telemetry into human-readable ROI narratives. | Data-driven decision making. |
| **Campaign Agent** | `CAMPAIGN_AGENT` | Optimizes cross-channel budgets based on real-time CPA. | Maximum ROI. |

---

## 2. Roadmap: Building Agents with Real Data

### Phase 1: Database & Knowledge Foundation
1.  **Entity Mapping:** Populate your `BrandKnowledgeItem` table with verified brand style guides, PDF manuals, and tone directives.
2.  **Auth Integration:** Ensure every agent run is associated with a `workspaceId` and `brandId` to enforce strict data silo boundaries.
3.  **Schema Migration:** Ensure the `agents` table has `prompt_template` (string) and `brand_scope` (array) columns to allow customized agent behaviors.

### Phase 2: Execution Logic (The "Brain")
To move from mock to real data, update `src/app/api/ai-agents/run/route.ts`:
1.  **Dynamic Context Injection:**
    ```typescript
    // Pseudo-code for route.ts integration
    const brandKnowledge = await supabaseAdmin
      .from("brand_knowledge_items")
      .select("content")
      .eq("brand_id", agentRow.brand_scope[0]); // Fetch relevant context
    
    const context = brandKnowledge.data.map(k => k.content).join("\n\n");
    // Inject context into system prompt
    const systemPrompt = `Use this brand knowledge: ${context}. Agent Role: ${agentRow.role}`;
    ```
2.  **RAG (Retrieval-Augmented Generation):** For large knowledge bases, use vector search (Supabase pgvector) to inject only the *most relevant* knowledge snippets into the system prompt rather than everything.

### Phase 3: Feedback Loops & Training
1.  **Human-in-the-loop (HITL):** Ensure agents are set to `AI_PLUS_HUMAN` mode during the initial weeks. Use the `agent_escalations` table to track every time an agent's output is *rejected* or *edited*.
2.  **Reinforcement Tuning:** Periodically export `agent_escalations` data and use it to refine your `systemPrompt` or `prompt_template`. This is effectively "tuning the model with human data."

---

## 3. Implementation Steps for Real Integration

1.  **Configure API Keys:** Update your VPS environment variables with production-grade API keys (Gemini, OpenAI, or Anthropic).
2.  **Connect Data Sources:** Link your Supabase `media_assets` and `contact_identity` tables to agent queries.
3.  **Deploy Agent Centre:** Once the API is pointing to production DB and keys, the UI (`src/app/ai-agent-centre/page.tsx`) will immediately reflect real agent performance.
4.  **Audit Logs:** Monitor the `agent_runs` table daily to verify token usage, credits cost, and outcome quality.

---

*This document is stored at: `E:\TECHBRIDGE\OmniBrand\omnibrand\docs\AI-AGENT-DEVELOPMENT-ROADMAP.md`*
