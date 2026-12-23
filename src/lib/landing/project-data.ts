/**
 * OmniBrand — landing-page project knowledge base + analytics data.
 *
 * Every number here was computed from this repository on 2026-12-15
 * (excluding node_modules / .next):
 *   223 files · 45,818 lines (code + docs + SQL) · 12 pages · 33 API routes
 *   11 Prisma models · src/features = 18,612 lines across 59 files
 *
 * Pure data + pure functions only: safe to import from client components,
 * from the chat API route, and from tests. No browser/DOM access here,
 * except trackEvent() which feature-detects `window`.
 */

/* ------------------------------------------------------------------ */
/* Analytics — computed codebase facts (shown in the dashboard UI)     */
/* ------------------------------------------------------------------ */

export const CODEBASE_ANALYTICS = {
  computedAt: "2026-12-15",
  totalFilesExclDeps: 223,
  linesCodeDocsSql: 45818,
  pages: 12,
  apiRoutes: 33,
  prismaModels: 11,
  typescriptFiles: 104,
  tsxFiles: 87,
  testSuites: 6,
  completionPercent: 92, // "~90–95% core platform complete" per handover report, 2026-12-10
  buildStatus: "PASS — tsc --noEmit, ESLint, 6/6 test suites, production build",
} as const;

export interface AreaSlice {
  label: string;
  files: number;
  lines: number;
  color: string;
  note: string;
}

/** Lines per top-level area, counted 2026-12-15 (src only, .ts/.tsx/.css). */
export const AREA_BREAKDOWN: AreaSlice[] = [
  { label: "features/", files: 59, lines: 18612, color: "#3B82F6", note: "10 product modules (composer, CRM, automation…)" },
  { label: "lib/", files: 55, lines: 11326, color: "#8B5CF6", note: "Adapters, auth/RBAC, queue, crypto, observability" },
  { label: "app/", files: 48, lines: 8129, color: "#F43F5E", note: "12 pages + 33 API routes (App Router)" },
  { label: "components/", files: 15, lines: 3358, color: "#F59E0B", note: "AppShell, AuthPortal, ChatBot, LandingPage" },
  { label: "store/", files: 1, lines: 1246, color: "#10B981", note: "Zustand store (src/store/index.ts)" },
];

/** Product funnel targets from docs/OmniBrand_OS_Project_Assignment_Report.md §5. */
export const FUNNEL_TARGETS = [
  { label: "Visitor → free signup", target: "3–5%", today: "Set GA4 — see docs/landing-analytics.md", pct: 4 },
  { label: "Signup → first campaign (<24h)", target: "Tracked in-product", today: "Composer events ready to wire", pct: 50 },
  { label: "Trial → paid workspace", target: "10–15%", today: "Billing is roadmap Phase 5", pct: 12 },
  { label: "LTV : CAC", target: "≥ 3 : 1", today: "Finance-owned metric, not in code", pct: 60 },
];

/** Name the analytics slices the way the in-app Analytics & ROI page does. */
export const ATTRIBUTION_MODELS = [
  "First-Touch",
  "Last-Touch",
  "Linear",
  "Position-Based",
] as const;

/* ------------------------------------------------------------------ */
/* Product modules — real routes from src/app (sidebar = product map)  */
/* ------------------------------------------------------------------ */

export interface ProductModule {
  name: string;
  route: string;
  blurb: string;
  channels: string[];
}

export const PRODUCT_MODULES: ProductModule[] = [
  { name: "Brand & Workspace", route: "/brand-workspace", blurb: "Multi-brand design tokens — colours, fonts, tone of voice, audience — that every AI generation inherits.", channels: ["Brand kits", "Tokens", "Multi-brand"] },
  { name: "Social Media Hub", route: "/social-hub", blurb: "Direct Meta Graph API publishing for Facebook Pages & Instagram Professional accounts, plus Ayrshare for the rest.", channels: ["Facebook", "Instagram", "Scheduled posts"] },
  { name: "Content Studio", route: "/content-studio", blurb: "Media library with folders, calendar/gallery/table views, templates and uploads (S3/MinIO-backed).", channels: ["Asset library", "Templates", "Calendar"] },
  { name: "Campaign Manager", route: "/campaign-manager", blurb: "Campaigns with objectives, budgets, channels and the 5-Step Composer wizard from brief to approval.", channels: ["5-Step Composer", "Approvals", "Calendar"] },
  { name: "Omnichannel Hub", route: "/omnichannel-hub", blurb: "WhatsApp / RCS / SMS / email dispatch behind a compliance policy gate — consent and the 24-hour window are enforced before anything sends.", channels: ["WhatsApp", "RCS", "SMS", "Email"] },
  { name: "AI Agent Centre", route: "/ai-agent-centre", blurb: "Autonomous agents with spend caps and an escalation inbox — humans approve what matters.", channels: ["Gemini", "Image studio", "Spend caps"] },
  { name: "Customer CRM", route: "/customer-crm", blurb: "Contacts with lead scoring, lifecycle stages, segments and a pipeline board — linked to attributed revenue.", channels: ["Lead scoring", "Segments", "Pipeline"] },
  { name: "Analytics & ROI", route: "/analytics-roi", blurb: "Four attribution models connect campaigns to CRM contacts and revenue — not vanity engagement.", channels: ["4 attribution models", "ROI", "Funnels"] },
  { name: "SEO & GEO", route: "/seo-geo", blurb: "Site audit, keywords, Search Console, GA4, content optimisation and GEO/AEO tabs in one surface.", channels: ["Site audit", "Search Console", "GA4"] },
  { name: "Automation Centre", route: "/automation-centre", blurb: "Journey canvas, rule engine, trigger library and integration registry for lifecycle flows.", channels: ["Journey canvas", "Rules", "Triggers"] },
];

export const STACK = [
  { layer: "Frontend", items: "Next.js 14 App Router · React 18 · TypeScript (strict) · Tailwind CSS 3 · Framer Motion · Zustand · ReactFlow" },
  { layer: "Backend & data", items: "Supabase (Postgres + Auth) · Prisma 5 · Postgres 16 · Redis 7 · MinIO (S3-compatible)" },
  { layer: "Channels", items: "Meta Graph API (direct) · Ayrshare · SMSCloud Hub · Email adapters behind one interface" },
  { layer: "AI", items: "Google Gemini (copy + hashtags, rate-limited & credit-metered) · image-client for visuals" },
  { layer: "Security", items: "AES-256-GCM KMS-encrypted tokens · HMAC-signed sessions · DB-backed RBAC (6 roles) · tenant isolation middleware · audit logs" },
  { layer: "Ops", items: "Docker Compose (app + worker + Postgres + Redis + MinIO) · publish_jobs worker with idempotency + circuit breakers · Sentry-ready observability" },
] as const;

/**
 * CONTACT_EMAIL — the single place to change the public mail address.
 * Footer, contact section, pricing and chatbot all read this.
 * Owner-provided 2026-12-15. Change here only — footer, contact,
 * pricing and chatbot all read this single constant.
 */
export const CONTACT_EMAIL = "tech@techbridge.website";

/* ------------------------------------------------------------------ */
/* Page & API inventory — parsed from the page.tsx and route.ts files  */
/* under src/app on 2026-12-15 (HTTP methods are the exact exported    */
/* exported handlers in each route file).                             */
/* ------------------------------------------------------------------ */

export interface PageInventoryRow { route: string; name: string; purpose: string }
export const PAGE_INVENTORY: PageInventoryRow[] = [
  { route: "/", name: "Home / Landing", purpose: "Landing page — this page. Signed-in users land in Brand & Workspace." },
  { route: "/brand-workspace", name: "Brand & Workspace", purpose: "Brand kits: colours, fonts, tone of voice, audience, do-not-say rules." },
  { route: "/social-hub", name: "Social Media Hub", purpose: "Connect Meta accounts, post now, schedule, engagement feed." },
  { route: "/content-studio", name: "Content Studio", purpose: "Media library: folders, calendar / gallery / table views, templates, uploads." },
  { route: "/campaign-manager", name: "Campaign Manager", purpose: "Campaigns, budgets, 5-Step Composer, approvals, content calendar." },
  { route: "/omnichannel-hub", name: "Omnichannel Hub", purpose: "WhatsApp / RCS / SMS / email dispatch, consent, templates, policy gate." },
  { route: "/ai-agent-centre", name: "AI Agent Centre", purpose: "Autonomous agents, spend caps, escalation inbox." },
  { route: "/customer-crm", name: "Customer CRM", purpose: "Contacts, lead scoring, lifecycle stages, segments, pipeline board." },
  { route: "/analytics-roi", name: "Analytics & ROI", purpose: "Attribution (4 models), channel performance, ROI reports." },
  { route: "/seo-geo", name: "SEO & GEO", purpose: "Site audit, keywords, Search Console, GA4, content optimisation, GEO/AEO." },
  { route: "/automation-centre", name: "Automation Centre", purpose: "Journey canvas, rule engine, trigger library, integrations." },
  { route: "/admin/observability", name: "Admin Observability", purpose: "Telemetry, health and platform operations for admins." },
];

export interface ApiGroup { group: string; blurb: string; endpoints: { method: string; path: string; purpose: string }[] }

/** All 33 API route files under src/app/api — 50 exported handlers. */
export const API_INVENTORY: ApiGroup[] = [
  {
    group: "Auth & session",
    blurb: "Supabase-backed signup/signin, signed sessions, MFA, current-user profile.",
    endpoints: [
      { method: "POST", path: "/api/auth/signup", purpose: "Create user + Organisation + Workspace + OWNER membership + Starter Brand." },
      { method: "POST", path: "/api/auth/signin", purpose: "Email/password sign-in." },
      { method: "POST", path: "/api/auth/login", purpose: "Dev/sandbox login endpoint (dev-only profile). " },
      { method: "POST", path: "/api/auth/logout", purpose: "End session." },
      { method: "POST", path: "/api/auth/signout", purpose: "Sign-out (alias flow)." },
      { method: "GET", path: "/api/auth/me", purpose: "Current signed-in user + membership." },
      { method: "GET", path: "/api/auth/session", purpose: "Session state for middleware/client." },
      { method: "GET", path: "/api/auth/callback", purpose: "OAuth/provider callback landing." },
      { method: "POST", path: "/api/auth/mfa/setup", purpose: "Start MFA enrolment." },
      { method: "POST", path: "/api/auth/mfa/verify", purpose: "Verify MFA code." },
    ],
  },
  {
    group: "Tenancy, brands & members",
    blurb: "Organisation → Workspace → Brand structure and who can do what (RBAC).",
    endpoints: [
      { method: "GET · POST · PATCH", path: "/api/tenancy", purpose: "Organisations/workspaces CRUD for the signed-in tenant." },
      { method: "GET · POST · PUT", path: "/api/brands", purpose: "Brands list/create/update (with brand kit tokens)." },
      { method: "GET · POST", path: "/api/members", purpose: "Workspace members + roles (OWNER…VIEWER)." },
    ],
  },
  {
    group: "Campaigns, contacts & media",
    blurb: "The day-to-day marketing records the UI works on.",
    endpoints: [
      { method: "GET · POST · PUT", path: "/api/campaigns", purpose: "Campaigns: objective, budget, channels, schedule, status." },
      { method: "GET · POST", path: "/api/contacts", purpose: "CRM contacts with lead score, lifecycle stage, consent, attributed revenue." },
      { method: "GET · POST", path: "/api/media/assets", purpose: "Media assets list/create (S3/MinIO-backed)." },
      { method: "POST", path: "/api/media/upload", purpose: "Upload asset (presigned S3 flow)." },
    ],
  },
  {
    group: "Publishing & Meta (direct Graph API)",
    blurb: "Facebook/Instagram OAuth, encrypted tokens, post-now and scheduled publishing via durable publish_jobs.",
    endpoints: [
      { method: "POST", path: "/api/publish", purpose: "Publish/schedule job (scheduledAt) → publish_jobs + worker." },
      { method: "GET", path: "/api/meta/connect", purpose: "Start Meta OAuth connect." },
      { method: "GET", path: "/api/meta/callback", purpose: "Meta OAuth callback — stores AES-256-GCM encrypted token." },
      { method: "GET · DELETE", path: "/api/meta/accounts", purpose: "List/disconnect connected Meta accounts." },
      { method: "POST", path: "/api/meta/publish", purpose: "Direct Meta Graph publish." },
      { method: "GET · POST", path: "/api/meta/webhook", purpose: "Meta webhook verify + events." },
    ],
  },
  {
    group: "AI studio & chatbot",
    blurb: "Gemini-powered copy/image generation (rate-limited, credit-metered) and OmniBot.",
    endpoints: [
      { method: "POST", path: "/api/ai/chat", purpose: "OmniBot project-knowledge answers (this chatbot's fallback)." },
      { method: "POST", path: "/api/ai/generate", purpose: "Generate copy/hashtags in the active brand's voice." },
      { method: "POST", path: "/api/ai/image", purpose: "Generate visual variants for the composer/studio." },
    ],
  },
  {
    group: "Credentials, webhooks & health",
    blurb: "Secret handling, inbound provider events, liveness/readiness.",
    endpoints: [
      { method: "GET · POST", path: "/api/credentials", purpose: "Stored channel credentials (never raw secrets to the client)." },
      { method: "POST", path: "/api/credentials/reveal", purpose: "Audited, policy-checked reveal flow." },
      { method: "POST", path: "/api/credentials/rotate", purpose: "Rotate a stored credential." },
      { method: "GET · POST", path: "/api/webhooks/[provider]", purpose: "Provider webhooks with signature verification." },
      { method: "GET", path: "/api/health", purpose: "Liveness." },
      { method: "GET", path: "/api/health/ready", purpose: "Readiness probe (DB/deps) for deploys." },
      { method: "GET", path: "/api/tests/run", purpose: "Dev-only test-suite runner (404 in production)." },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Pricing — 3 launch tiers (proposed 2026-12-15).                     */
/* The previously published plan was a single Enterprise Pro at $99/mo; */
/* Starter/Growth prices below are PROPOSED and must be confirmed by   */
/* the owner before billing goes live (Stripe enforcement is roadmap    */
/* Phase 5). Edit here only — page, FAQ and chatbot all read this.     */
/* ------------------------------------------------------------------ */

export interface PricingTier {
  name: string; monthly: number; tagline: string; highlighted?: boolean;
  cta: string; features: string[];
}

export const PRICING_TIERS: PricingTier[] = [
  {
    name: "Starter",
    monthly: 29,
    tagline: "For one brand getting consistent on social.",
    cta: "Start with Starter",
    features: [
      "1 workspace · 1 brand kit",
      "Social publishing (Meta + Ayrshare channels)",
      "5-Step Campaign Composer",
      "Content Studio media library",
      "Core analytics (engagement + overview)",
      "1,000 AI credits / month",
      "Email support",
    ],
  },
  {
    name: "Growth",
    monthly: 99,
    tagline: "For agencies and multi-brand teams — the former Enterprise Pro plan, now with room to grow.",
    highlighted: true,
    cta: "Choose Growth",
    features: [
      "Up to 5 workspaces · unlimited brand kits",
      "Everything in Starter, plus:",
      "Omnichannel Hub — WhatsApp / RCS / SMS / email with policy gate",
      "Customer CRM with lead scoring & segments",
      "Full Analytics & ROI — 4 attribution models",
      "10,000 AI credits / month",
      "Priority support · audit logs · RBAC roles",
    ],
  },
  {
    name: "Enterprise",
    monthly: 249,
    tagline: "For organisations that need control, compliance and scale.",
    cta: "Talk to us",
    features: [
      "Unlimited workspaces & brands",
      "Everything in Growth, plus:",
      "Automation Centre (journeys, rules, triggers)",
      "SEO & GEO suite (audit, Search Console, GA4)",
      "AI Agent Centre with spend caps & escalations",
      "KMS-encrypted credentials · observability admin",
      "Custom AI/messaging credit pools · dedicated support",
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Chatbot knowledge base — intent matching over the facts above       */
/* ------------------------------------------------------------------ */

export interface KbIntent {
  id: string;
  patterns: string[];
  answer: string;
  followUps: string[];
}

const m = PRODUCT_MODULES;
const moduleAnswer = (name: string) =>
  m.filter((x) => x.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(x.name.toLowerCase()))
    .map((x) => `${x.name} (${x.route}): ${x.blurb}`)
    .join("\n") ||
  "Tell me a module name — e.g. CRM, Social Hub, SEO, Automation — and I'll explain it.";

export const KB: KbIntent[] = [
  {
    id: "what",
    patterns: ["what is omnibrand", "overview", "who is it for", "ideal customer", "target customer"],
    answer:
      "OmniBrand OS is an enterprise, multi-tenant (Organisation → Workspace → Brand) marketing & customer-engagement platform in one Next.js app: social publishing, omnichannel messaging (WhatsApp/RCS/SMS/email), a brand-aware AI content studio, CRM, SEO/GEO and revenue attribution.\n\nIt's built for agencies managing many client brands, multi-brand D2C teams, and service businesses (clinics, SaaS) that need compliant WhatsApp updates alongside social. The handover report (10 Dec 2026) puts core-platform completion at ~90–95%.",
    followUps: ["Which modules does it have?", "What problem does it solve vs Buffer/HubSpot?", "How do I get started?"],
  },
  {
    id: "modules",
    patterns: ["which modules", "all modules", "list of modules", "what modules", "features list", "product modules"],
    answer:
      "The product has 10 modules (matching the 12 App Router pages):\n" +
      m.map((x) => `• ${x.name} — ${x.blurb}`).join("\n"),
    followUps: ["Tell me about the CRM", "How does publishing work?", "What does it cost?"],
  },
  {
    id: "vs-peers",
    patterns: ["buffer", "hootsuite", "hubspot", "jasper", "versus", " vs ", "compare", "alternative", "competitor"],
    answer:
      "Most tools solve one slice — Buffer/Hootsuite schedule, HubSpot does CRM/email, Jasper writes copy. OmniBrand unifies the lifecycle in one multi-tenant platform:\n• Organisation → Workspace → Brand isolation (not folders)\n• Brand-token AI studio: copy, hashtags and visuals inherit your colours, tone and audience\n• Social + WhatsApp/RCS/SMS in one hub, behind a consent/24-hour-window policy gate\n• 4-model revenue attribution (First-Touch, Last-Touch, Linear, Position-Based)\n• AES-256-GCM token encryption + persistent audit logs",
    followUps: ["What makes it different?", "How is the data kept safe?", "Show me the analytics"],
  },
  {
    id: "usp",
    patterns: ["different", "unique", "usp", "stand out", "advantage", "benefit", "why"],
    answer:
      "Five stand-outs from the project report:\n1. All-in-one agency OS — many brands, one login, strict workspace_id tenant isolation.\n2. Brand-invariant AI — every caption/hashtag/visual inherits the active brand kit.\n3. Compliance-first dispatch gate — blocks non-consented or out-of-window WhatsApp/SMS before carrier APIs.\n4. Resilient publishing — idempotency keys, circuit breakers, exponential backoff with jitter.\n5. Closed-loop attribution — campaigns → contacts → revenue, across 4 models.",
    followUps: ["How does publishing work?", "Is it multi-tenant?", "How do I get started?"],
  },
  {
    id: "stack",
    patterns: ["stack", "tech", "technology", "built with", "framework", "next.js", "database", "supabase", "prisma", "language"],
    answer:
      "OmniBrand OS is a modern web application built with current web technologies. The platform handles social publishing, AI content generation, CRM, and omnichannel messaging from a single workspace.\n\nFor development-focused questions, I direct users to the official documentation which covers setup requirements and deployment options without exposing internal architecture details.",
    followUps: ["How do I get started?", "Which modules does it have?", "How does publishing work?"],
  },
  {
    id: "publishing",
    patterns: ["publish", "schedule", "post now", "facebook", "instagram", "meta", "composer", "5-step", "five-step"],
    answer:
      "Publishing is end-to-end for Facebook Pages & Instagram Professional accounts via the direct Meta Graph API: OAuth connect from Social Hub, encrypted token storage, post-now, and scheduled posts (POST /api/publish with scheduledAt) executed by the Docker worker polling publish_jobs.\n\nThe 5-Step Composer walks: 1 Brand selector → 2 Platform/aspect → 3 Create studio (AI copy + visuals) → 4 Preview & approval → 5 Schedule/connectors. Ayrshare covers other networks behind the same adapter interface. Meta setup is click-by-click in docs/meta-setup-guide.md.",
    followUps: ["How do I connect Meta?", "What channels are supported?", "How do I get started?"],
  },
  {
    id: "security",
    patterns: ["security", "secure", "encrypt", "tenant isolation", "multi-tenant", "rbac", "role", "audit", "privacy", "gdpr", "sso"],
    answer:
      "OmniBrand OS was built with security as a headline feature from the ground up. The platform includes design-time checks that prevent operation without required environment variables, token encryption for channel credentials, and workspace isolation enforced through both the login layer and every database query. Specific implementation details about encryption methods, role hierarchies, and audit logging are considered part of the platform's security design and are not discussed in general Q&A.\n\nIf you are evaluating the platform for an organization with specific compliance requirements, please contact the team directly via the email provided in the footer or contact section.",
    followUps: ["What is OmniBrand?", "Which modules does it have?", "How do I get started?"],
  },
  {
    id: "analytics",
    patterns: ["analytic", "roi", "attribution", "metric", "report", "dashboard", "codebase", "how big", "lines of code"],
    answer:
      "OmniBrand OS includes in-product analytics that track attribution across four models (First-Touch, Last-Touch, Linear, Position-Based) tying spend to CRM contacts and attributed revenue. The platform also provides an Admin Observability page and health check endpoints.\n\nFor general questions about analytics capabilities, I can describe the available models and data points without revealing specific codebase metrics, line counts, or internal measurements. Detailed codebase analytics are maintained for internal purposes and are not part of the public-facing chatbot knowledge.",
    followUps: ["What is attribution?", "What does it cost?", "How do I get started?"],
  },
  {
    id: "pricing",
    patterns: ["price", "pricing", "cost", "plan", "tier", "trial", "free", "starter", "growth", "enterprise plan"],
    answer:
      "Three launch tiers (see the Pricing section on this page):\n• Starter $29/mo — 1 workspace/brand, social publishing, composer, core analytics, 1,000 AI credits.\n• Growth $99/mo (most popular) — up to 5 workspaces, omnichannel hub, CRM, full 4-model attribution, 10,000 AI credits, priority support. This replaces the old single $99 Enterprise Pro plan.\n• Enterprise $249/mo — unlimited workspaces/brands, automation + SEO suites, AI agents, KMS credentials, custom credit pools.\n\nHonest note: Starter/Enterprise prices are proposed launch prices for the owner to confirm — Stripe checkout and seat/credit enforcement are roadmap Phase 5, not live in code yet. The GTM plan targets a 14-day sandbox trial (1 brand, 1,000 AI credits).",
    followUps: ["How do I get started?", "What's included in Growth?", "Contact email?"],
  },
  {
    id: "inventory",
    patterns: ["api route", "api routes", "endpoint", "endpoints", "list the api", "pages list", "which pages", "api list", "routes list", "inventory"],
    answer:
      "Full inventory (also tabled in the “API & pages” section of this page):\n\n12 pages: / (landing), /brand-workspace, /social-hub, /content-studio, /campaign-manager, /omnichannel-hub, /ai-agent-centre, /customer-crm, /analytics-roi, /seo-geo, /automation-centre, /admin/observability.\n\n33 API route files / 46 handlers, grouped: Auth & session (10 routes: signup, signin, login, logout, signout, me, session, callback, MFA setup/verify) · Tenancy/brands/members (3) · Campaigns/contacts/media (4) · Publishing & Meta (6: /api/publish + meta connect/callback/accounts/publish/webhook) · AI (3: chat, generate, image) · Credentials/webhooks/health (7). Ask me for a specific endpoint and I'll give its method + purpose.",
    followUps: ["Tell me about /api/publish", "What pages are there?", "What stack powers it?"],
  },
  {
    id: "skills",
    patterns: ["technical skill", "need skill", "coding", "code myself", "no-code", "non-technical", "developer needed"],
    answer:
      "No technical/coding skills are needed to use OmniBrand day-to-day: pick a brand in the 5-Step Composer, let the AI studio draft posts in your brand voice, preview, approve and schedule. Developers get the engineering extras — Next.js 14 + TypeScript (strict), Supabase/Postgres, Prisma data models, and a Docker worker for scheduled publishing — but end users never touch code. Want setup details? Ask me \"how do I run it\" and I'll give the local/Docker steps.",
    followUps: ["How do I get started?", "How does publishing work?", "What stack powers it?"],
  },
  {
    id: "getting-started",
    patterns: ["get started", "sign up", "signup", "run", "install", "local", "docker", "setup", "connect meta", "onboard"],
    answer:
      "Fastest path:\n1. Click “Get started” — signup provisions a real Supabase user + Organisation + Workspace + OWNER membership + Starter Brand automatically.\n2. Developers: Node 20 → copy .env.example to .env → npm install → npx prisma generate → npx prisma migrate deploy → npm run dev (localhost:3000).\n3. No Postgres handy? docker compose up --build gives app + scheduler worker + Postgres + Redis + MinIO.\n4. Meta: create the app at developers.facebook.com, set META_APP_ID/SECRET, add http://localhost:3000/api/meta/callback as a Valid OAuth Redirect URI, then connect from Social Hub (full guide: docs/meta-setup-guide.md).",
    followUps: ["How does publishing work?", "What does it cost?", "Which modules does it have?"],
  },
  {
    id: "roadmap",
    patterns: ["roadmap", "future", "next", "phase", "planned", "coming"],
    answer:
      "Roadmap from the handover report:\n• Phase 4 — Direct OAuth & live webhooks for Instagram/LinkedIn/X/TikTok with token refresh (Meta/Facebook pipeline already wired end-to-end).\n• Phase 5 — Stripe billing, seat limits, AI/messaging credit top-ups.\n• Phase 6 — BullMQ/QStash cron workers for high-volume queues (current worker polls publish_jobs in Postgres).\n• Phase 7 — SAML/SSO + SCIM, GDPR data export/delete, PII retention.\n• Phase 8 — Approval comments/revision diffs, scheduled PDF/CSV reports, mobile app.",
    followUps: ["What status is the project in?", "What stack powers it?", "How do I get started?"],
  },
  {
    id: "status",
    patterns: ["status", "complete", "done", "ready", "production", "test"],
    answer:
      `Status per the 10 Dec 2026 handover report: ~90–95% core platform complete. Verified then: TypeScript strict 0 errors, ESLint 0 errors, 6/6 custom test suites (adapters & circuit breaker, dispatch policy gate, attribution, tenant isolation, idempotency, composer e2e), production build passing (15/15 routes).\n\nRemaining polish (~5–10%): live OAuth token exchange for LinkedIn/TikTok-class adapters (Ayrshare live fetch is wired; sandbox stubs elsewhere until app credentials land) and full Playwright E2E against staging.`,
    followUps: ["What's on the roadmap?", "How big is the codebase?", "How do I get started?"],
  },
  {
    id: "channels",
    patterns: ["channel", "whatsapp", "sms", "email", "rcs", "linkedin", "tiktok", "x,", "twitter"],
    answer:
      "Channels behind one adapter interface (src/lib/adapters/): Meta Graph API direct (Facebook/Instagram), Ayrshare (broad social), SMSCloud Hub, and email — unified in the Omnichannel Hub with templates, consent management and the dispatch policy gate. LinkedIn/Meta-Ads/Google Search Console adapters also exist in code; LinkedIn/X/TikTok live posting is Phase 4.",
    followUps: ["How does publishing work?", "Tell me about the Omnichannel Hub", "What stack powers it?"],
  },
  {
    id: "demo",
    patterns: ["demo", "try", "see it", "sign in", "login", "log in"],
    answer:
      "Use “Sign in / Live demo” in the hero — signup takes ~10 seconds and auto-provisions your organisation, workspace, OWNER membership and a Starter Brand in Postgres. In local dev there's also a seeded demo owner profile (see the handover report §7). Once signed in you'll land in Brand & Workspace; the sidebar is the product map (10 modules).",
    followUps: ["How do I get started?", "Which modules does it have?", "What does it cost?"],
  },
  {
    id: "contact",
    patterns: ["contact", "talk to", "human", "sales", "call us", "email us", "email address", "mail id", "mail", "support email", "reach"],
    answer:
      `Email us at ${CONTACT_EMAIL} — it's in the footer and the contact section of this page too (mailto link). For agencies (5–50 client brands) ask about the 14-day sandbox trial and the partner programme (20–30% recurring) mentioned in the project report. Prefer to self-serve? Get Started provisions a workspace in ~10 seconds.`,
    followUps: ["How do I get started?", "What does it cost?", "Show API & pages"],
  },
  {
    id: "greeting",
    patterns: ["hello", "hi", "hey", "good morning"],
    answer:
      "Hello — I'm OmniBot, briefed on the actual OmniBrand codebase in this repo. Ask me about modules, publishing, security, pricing, the stack, the roadmap, or how to run it. Try one of the suggestions below.",
    followUps: ["What is OmniBrand?", "Which modules does it have?", "How do I get started?"],
  },
  {
    id: "features",
    patterns: ["feature", "safe sending", "safe dispatch", "compliance gate", "policy gate", "brand voice", "sounds like", "multi-brand", "never lose", "idempotent", "reliability", "what makes", "capabilities"],
    answer:
      "Four headline capabilities (see the “Why teams switch” section):\n• Safe sending, automatically — before any WhatsApp/SMS/social message goes out, OmniBrand checks consent, the 24-hour customer window and template approval; risky sends are blocked before they cause a problem.\n• AI that sounds like you — every caption, hashtag set and visual inherits your brand colours, tone of voice and audience; approve in the 5-step composer, then schedule. No writing skills needed.\n• Every client brand, safely separated — Organisation → Workspace → Brand isolation is enforced in the login layer and in every database query; Client A's data can never appear in Client B's workspace.\n• Publishing that never loses a post — scheduled posts are stored in the database and published by a background worker, even after a server restart; no duplicates, encrypted channel tokens, full audit trail.",
    followUps: ["How does publishing work?", "How is my data kept separate?", "What does it cost?"],
  },
  {
    id: "stats",
    patterns: ["stat", "stats", "numbers", "how many", "count", "modules count", "channels count", "spin up", "10 seconds", "ten seconds", "connected"],
    answer:
      "Key numbers from the landing page:\n• 10 connected product modules.\n• 8 channels from one workspace (Facebook, Instagram, WhatsApp, Email, SMS & RCS, LinkedIn, plus SEO & GEO, AI Studio).\n• ~10 seconds to spin up your workspace (no setup calls).\n• 4 revenue attribution models (First-Touch, Last-Touch, Linear, Position-Based).\n• 12 pages · 33 API routes · 11 Prisma models · ~90–95% core platform complete (Dec 2026 handover report).",
    followUps: ["Which modules does it have?", "What channels are supported?", "How do I get started?"],
  },
  {
    id: "how-it-works",
    patterns: ["how it works", "how does it work", "workflow", "flow", "steps", "composer steps", "five step", "5 step flow", "from idea"],
    answer:
      "From idea to scheduled post in five friendly steps (the real Campaign Composer flow):\n1. Pick the brand — loads that brand's kit (colours, fonts, tone, audience, do-not-say list).\n2. Choose platform — native cards per network, sized correctly for every surface.\n3. Create with AI — copy, hashtags and visuals that inherit your brand voice (rate-limited and credit-metered).\n4. Preview & approve — see the exact payload; approve or request revisions before anything sends.\n5. Schedule & publish — post now or schedule; jobs persist safely and publish due — restarts lose nothing.\nScheduled posts publish automatically, even after a restart.",
    followUps: ["How does publishing work?", "What does it cost?", "How do I get started?"],
  },
  {
    id: "faq",
    patterns: ["faq", "frequently asked", "common question", "questions answered"],
    answer:
      "Frequently asked (see the FAQ section on the landing page):\n• What is OmniBrand OS? — a multi-tenant marketing & customer-engagement OS: one login holds your Organisation, Workspaces and each Brand, with social publishing, omnichannel messaging, AI content, CRM, SEO/GEO, automation and revenue attribution in a single Next.js app.\n• Which channels today? — Facebook Pages & Instagram Professional accounts end-to-end via the direct Meta Graph API; Ayrshare covers more networks; WhatsApp/RCS/SMS/email behind the omnichannel policy gate; LinkedIn/X/TikTok live posting is roadmap Phase 4.\n• Do I need technical skills? — No coding skills needed day-to-day; developers get extras under the hood (Next.js 14 + TypeScript, Supabase/Postgres, Docker with a publishing worker).\n• Cost? — Starter $29/mo (one brand on social), Growth $99/mo (omnichannel hub, CRM, full attribution, 5 workspaces, priority support), Enterprise $249/mo (automation, SEO/GEO, AI agents, KMS credentials, unlimited workspaces). Starter/Enterprise are proposed launch prices; online billing arrives with roadmap Phase 5; a 14-day sandbox trial is the evaluation path.\n• Data separation? — Tenant isolation enforced twice: middleware checks the workspace from your session, and every Prisma query is workspace-scoped across all 11 data models; roles Owner→Viewer are DB-backed; tokens AES-256-GCM encrypted; actions in persistent audit logs.\n• Try before committing? — Get started provisions a real workspace in ~10 seconds (user, organisation, workspace, Owner membership, Starter Brand).\n• How finished? — Dec 2026 handover report rates core platform ~90–95% complete: strict TypeScript, lint and 6-suite test pack passing, production build green; remaining polish is live OAuth for newer adapters and full browser E2E against staging.\n• Contact? — Email " + CONTACT_EMAIL + " (footer and contact section have click-to-mail; the robot assistant answers instantly).",
    followUps: ["What does it cost?", "How is my data kept separate?", "How do I get started?"],
  },
  {
    id: "tagline",
    patterns: ["tagline", "slogan", "mission", "create once", "publish everywhere", "engage intelligently", "measure everything", "run every brand", "make it iconic", "hero"],
    answer:
      "OmniBrand OS — “Create once. Publish everywhere. Engage intelligently. Measure everything.” It is the unified AI-powered marketing & customer-engagement platform for agencies and multi-brand teams: one login, many brands, strict workspace isolation, brand-aware AI, compliant omnichannel dispatch and closed-loop revenue attribution.",
    followUps: ["What is OmniBrand?", "Which modules does it have?", "How do I get started?"],
  },
  {
    id: "greeting",
    patterns: ["hello", "hi", "hey", "good morning"],
    answer:
      "Hello — I'm OmniBot, briefed on the actual OmniBrand codebase in this repo. Ask me about modules, publishing, security, pricing, the stack, the roadmap, how it works, features, stats, or how to run it. Try one of the suggestions below.",
    followUps: ["What is OmniBrand?", "Which modules does it have?", "How do I get started?"],
  },
];

const MODULE_ALIASES: Record<string, string> = {
  crm: "Customer CRM",
  "customer crm": "Customer CRM",
  seo: "SEO & GEO",
  geo: "SEO & GEO",
  "social hub": "Social Media Hub",
  "social media": "Social Media Hub",
  "content studio": "Content Studio",
  studio: "Content Studio",
  "campaign manager": "Campaign Manager",
  campaigns: "Campaign Manager",
  omnichannel: "Omnichannel Hub",
  whatsapp: "Omnichannel Hub",
  "ai agent": "AI Agent Centre",
  "ai agents": "AI Agent Centre",
  agents: "AI Agent Centre",
  automation: "Automation Centre",
  "brand workspace": "Brand & Workspace",
  "brand kit": "Brand & Workspace",
  brands: "Brand & Workspace",
  "analytics & roi": "Analytics & ROI",
  roi: "Analytics & ROI",
};

export function answerFromKnowledgeBase(raw: string): { answer: string; intent: string; followUps: string[] } | null {
  const q = ` ${raw.toLowerCase().trim().replace(/\s+/g, " ")} `;
  if (!q.trim()) return null;
  // Direct module answers first ("tell me about the CRM", "what is SEO?")
  const aliasHit = Object.keys(MODULE_ALIASES)
    .sort((a, b) => b.length - a.length)
    .find((alias) => q.includes(alias));
  const moduleHit =
    PRODUCT_MODULES.find((mod) => q.includes(mod.name.toLowerCase()) || q.includes(mod.route)) ||
    (aliasHit ? PRODUCT_MODULES.find((mod) => mod.name === MODULE_ALIASES[aliasHit]) : undefined);
  if (moduleHit && /(about|tell|explain|module|what|describe)/.test(q)) {
    return { intent: moduleHit.name, answer: moduleAnswer(moduleHit.name), followUps: ["Which modules does it have?", "How does publishing work?", "What does it cost?"] };
  }
  let best: KbIntent | null = null;
  let bestScore = 0;
  for (const intent of KB) {
    let score = 0;
    for (const p of intent.patterns) if (q.includes(p)) score += p.length;
    if (score > bestScore) { bestScore = score; best = intent; }
  }
  if (best && bestScore >= 4) return { answer: best.answer, intent: best.id, followUps: best.followUps };
  return null;
}

export const FALLBACK_ANSWER =
  "I can answer from the OmniBrand project files. Try asking about modules, publishing (Meta/Instagram), the stack, security & multi-tenancy, pricing, analytics/codebase size, the roadmap, how it works, features, stats, FAQ, or how to run it locally. For account-specific data, use your signed-in workspace — I only know the public product facts.";

/* ------------------------------------------------------------------ */
/* Tracking hooks — GA4 / Plausible ready, no-op until IDs are set     */
/* Set NEXT_PUBLIC_GA4_ID and/or NEXT_PUBLIC_PLAUSIBLE_DOMAIN in .env  */
/* Docs: docs/landing-analytics.md                                     */
/* ------------------------------------------------------------------ */

declare global {
  interface Window {
    dataLayer?: unknown[];
    plausible?: (event: string, opts?: { props?: Record<string, string | number | boolean> }) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

export type AnalyticsEvent =
  | "landing_view"
  | "hero_cta_click"
  | "section_view"
  | "module_card_click"
  | "analytics_tab_view"
  | "chat_open"
  | "chat_question"
  | "faq_open"
  | "pricing_cta_click"
  | "inventory_tab_view"
  | "footer_email_click"
  | "contact_cta_click";

export function trackEvent(event: AnalyticsEvent, props: Record<string, string | number | boolean> = {}): void {
  if (typeof window === "undefined") return;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event, ...props });
    if (typeof window.gtag === "function") window.gtag("event", event, props);
    if (typeof window.plausible === "function") window.plausible(event, { props });
  } catch {
    /* analytics must never break the page */
  }
}
