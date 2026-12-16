"use client";

/**
 * OmniBrand OS landing page — v6 VIBRANT (2026-12-15, owner feedback).
 *
 * Changes vs v5 (backed up in landing-backup-2026-12-15/v5-friendly/):
 * - DEVELOPERS / API section removed from the landing page entirely
 *   (nav, section, footer links). API facts remain available only
 *   through OmniBot answers; PAGE/API inventory data stays in
 *   project-data.ts for the bot and future admin use.
 * - Analytics dashboard remains removed (owner request, v5).
 * - Colourful vibrant-gradient design: blue→violet→rose hero mesh,
 *   per-feature tinted gradient cards, colour-rotating module icons,
 *   gradient How-it-works band, gradient highlighted pricing tier.
 * - OLD 3D cube (v2 OrbitScene) kept, in its dark showcase panel.
 * - Email: CONTACT_EMAIL (tech@techbridge.website) everywhere.
 */

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, ArrowUpRight, BarChart3, Bot, CalendarClock, Check, ChevronDown,
  Globe, KeyRound, Layers, Mail, Megaphone, Menu, Palette, Radio,
  ShieldCheck, Sparkles, Users2, Workflow, X, Zap,
} from "lucide-react";
import { OrbitScene } from "./OrbitScene";
import { CONTACT_EMAIL, PRICING_TIERS, PRODUCT_MODULES, trackEvent } from "@/lib/landing/project-data";

interface LandingPageProps { onGetStarted?: () => void; onViewDemo?: () => void; }

const MODULE_ICONS = [Palette, Zap, Megaphone, Radio, Bot, Users2, BarChart3, Globe, Workflow, Layers];

/** Rotating vibrant tints for module cards (icon bg gradient + text). */
const MODULE_TINTS = [
  "from-blue-500 to-sky-400 text-blue-700 bg-blue-50",
  "from-rose-500 to-pink-400 text-rose-600 bg-rose-50",
  "from-violet-500 to-purple-400 text-violet-700 bg-violet-50",
  "from-emerald-500 to-teal-400 text-emerald-700 bg-emerald-50",
  "from-amber-500 to-orange-400 text-amber-700 bg-amber-50",
];

const CHANNEL_PILLS: { label: string; cls: string }[] = [
  { label: "Facebook", cls: "bg-blue-50 text-blue-700 ring-blue-200" },
  { label: "Instagram", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
  { label: "WhatsApp", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  { label: "Email", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  { label: "SMS & RCS", cls: "bg-violet-50 text-violet-700 ring-violet-200" },
  { label: "LinkedIn", cls: "bg-sky-50 text-sky-700 ring-sky-200" },
  { label: "SEO", cls: "bg-teal-50 text-teal-700 ring-teal-200" },
];

const NAV = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
  { label: "Contact", href: "#contact" },
];

const COMPOSER_STEPS = [
  { title: "Pick the brand", desc: "Loads that brand's kit — colours, fonts, tone, audience, do-not-say list." },
  { title: "Choose platform", desc: "Native cards per network, sized correctly for every surface." },
  { title: "Create with AI", desc: "Copy, hashtags and visuals that inherit your brand voice — rate-limited and credit-metered." },
  { title: "Preview & approve", desc: "See the exact payload; approve or request revisions before anything sends." },
  { title: "Schedule & publish", desc: "Post now or schedule. Jobs persist safely and publish due — restarts lose nothing." },
];

const FAQS = [
  { q: "What exactly is OmniBrand OS?", a: "A multi-tenant marketing & customer-engagement operating system: one login holds your Organisation, its Workspaces and each Brand, with social publishing, omnichannel messaging, AI content, CRM, SEO/GEO, automation and revenue attribution in a single Next.js app." },
  { q: "Which channels can I publish to today?", a: "Facebook Pages and Instagram Professional accounts go end-to-end via the direct Meta Graph API (OAuth connect, encrypted tokens, post-now and scheduled posts). Ayrshare covers additional networks, and WhatsApp/RCS/SMS/email dispatch sits behind the omnichannel policy gate. LinkedIn/X/TikTok live posting is roadmap Phase 4." },
  { q: "Do I need technical skills to use it?", a: "No coding skills needed for day-to-day use: pick a brand, let the AI studio draft in your brand voice, preview, approve, schedule. Developers get extras under the hood (Next.js 14 + TypeScript, Supabase/Postgres, Docker stack with a publishing worker), and OmniBot in the corner can explain any technical detail — just ask it." },
  { q: "What does it cost — Starter vs Growth vs Enterprise?", a: "Starter ($29/mo) is one brand on social. Growth ($99/mo, replaces the old single Enterprise Pro plan) adds the omnichannel hub, CRM, full attribution, 5 workspaces and priority support. Enterprise ($249/mo) adds automation, SEO/GEO, AI agents, KMS credentials and unlimited workspaces. Starter/Enterprise are proposed launch prices awaiting owner confirmation; online billing arrives with roadmap Phase 5, and a 14-day sandbox trial is the evaluation path." },
  { q: "How is my data kept separate from other customers?", a: "Tenant isolation is enforced twice: middleware checks the workspace from your session, and every Prisma query is workspace-scoped across all 11 data models. Roles (Owner → Viewer) are database-backed, tokens are AES-256-GCM encrypted, and actions land in persistent audit logs." },
  { q: "Can I try it before committing?", a: "Yes — Get started provisions a real workspace in about 10 seconds (user, organisation, workspace, Owner membership and a Starter Brand). No technical setup needed to look around." },
  { q: "How finished is the product?", a: "The December 2026 handover report rates the core platform ~90–95% complete: strict TypeScript, lint and the 6-suite test pack passing, production build green. Remaining polish is mostly live OAuth for newer channel adapters and full browser E2E against staging." },
  { q: "How do I contact the team?", a: `Email us at ${CONTACT_EMAIL} — the footer and contact section have a click-to-mail button, and the robot assistant (bottom-right) waves hello and can answer instantly. For agency evaluations, mention your number of client brands and we'll route you correctly.` },
];

const FEATURES = [
  {
    icon: ShieldCheck, card: "from-blue-50 via-white to-white border-blue-200", iconCls: "bg-gradient-to-br from-blue-600 to-sky-400 shadow-blue-600/30",
    title: "Safe sending, automatically", desc: "Before any WhatsApp, SMS or social message goes out, OmniBrand checks consent, the 24-hour customer window and template approval. Anything risky is blocked before it can cause a problem.",
    chips: [["✓ Consent verified — send", "border-emerald-200 bg-emerald-50 text-emerald-700"], ["✕ Window expired — blocked", "border-rose-200 bg-rose-50 text-rose-700"]],
  },
  {
    icon: Sparkles, card: "from-violet-50 via-white to-white border-violet-200", iconCls: "bg-gradient-to-br from-violet-600 to-fuchsia-400 shadow-violet-600/30",
    title: "AI that sounds like you", desc: "Every caption, hashtag set and visual automatically inherits your brand colours, tone of voice and audience. Approve it in the 5-step composer, then schedule — done. No writing skills needed.",
    chips: [["Brand colours applied", "border-violet-200 bg-violet-50 text-violet-700"], ["Tone of voice applied", "border-violet-200 bg-violet-50 text-violet-700"], ["Human approval first", "border-violet-200 bg-violet-50 text-violet-700"]],
  },
  {
    icon: Users2, card: "from-amber-50 via-white to-white border-amber-200", iconCls: "bg-gradient-to-br from-amber-500 to-orange-400 shadow-amber-600/30",
    title: "Every client brand, safely separated", desc: "Organisation → Workspace → Brand isolation is enforced in the login layer and in every database query. Client A's data can never appear in Client B's workspace.",
    chips: [["Separate logins & roles", "border-amber-200 bg-amber-50 text-amber-800"], ["6 roles, Owner → Viewer", "border-amber-200 bg-amber-50 text-amber-800"]],
  },
  {
    icon: KeyRound, card: "from-emerald-50 via-white to-white border-emerald-200", iconCls: "bg-gradient-to-br from-emerald-500 to-teal-400 shadow-emerald-600/30",
    title: "Publishing that never loses a post", desc: "Scheduled posts are stored safely in the database and published by a background worker — even if the server restarts. No duplicates, encrypted channel tokens, and a full audit trail.",
    chips: [["No duplicate posts", "border-emerald-200 bg-emerald-50 text-emerald-700"], ["Encrypted tokens", "border-emerald-200 bg-emerald-50 text-emerald-700"], ["Audit trail", "border-emerald-200 bg-emerald-50 text-emerald-700"]],
  },
];

const shell = "mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 lg:py-20";
const h2 = "text-3xl font-extrabold tracking-tight text-slate-900 sm:text-[40px] sm:leading-tight";
const intro = "mt-4 max-w-2xl text-[17px] leading-relaxed text-slate-600";
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200";

export const LandingPage = ({ onGetStarted, onViewDemo }: LandingPageProps) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [annual, setAnnual] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const getStarted = () => { trackEvent("hero_cta_click", { cta: "get_started" }); onGetStarted?.(); };
  const demo = () => { trackEvent("hero_cta_click", { cta: "demo" }); onViewDemo?.(); };
  const mailTo = (where: string) => trackEvent(where === "footer" ? "footer_email_click" : "contact_cta_click", { where });

  useEffect(() => { trackEvent("landing_view", { page: "landing" }); }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F8FAFC] text-slate-800 antialiased">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between px-4 sm:px-6">
          <a href="#top" className={`flex items-center gap-2.5 rounded-lg ${focusRing}`} aria-label="OmniBrand OS — back to top">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 via-violet-500 to-rose-500 shadow-md shadow-blue-600/25"><ShieldCheck className="h-5 w-5 text-white" /></span>
            <span className="leading-none">
              <span className="block text-[17px] font-extrabold tracking-tight text-slate-900">OmniBrand</span>
              <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">Marketing OS</span>
            </span>
          </a>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Page sections">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className={`rounded-full px-3.5 py-2 text-sm font-semibold text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 ${focusRing}`}>{n.label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("header")} aria-label={`Email us at ${CONTACT_EMAIL}`} className={`hidden rounded-full border border-slate-200 bg-white p-2.5 text-slate-500 transition hover:border-blue-200 hover:text-blue-700 sm:block ${focusRing}`}><Mail size={18} /></a>
            <button onClick={demo} className={`hidden rounded-full px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 sm:block ${focusRing}`}>Sign in</button>
            <button onClick={getStarted} className={`rounded-full bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-600/30 transition hover:brightness-110 ${focusRing}`}>Get started</button>
            <button onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label={menuOpen ? "Close menu" : "Open menu"} className={`rounded-full border border-slate-200 bg-white p-2.5 text-slate-700 lg:hidden ${focusRing}`}>
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-slate-100 bg-white px-4 py-3 lg:hidden" aria-label="Mobile sections">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} className="block rounded-xl px-4 py-3 text-base font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700">{n.label}</a>
            ))}
            <button onClick={() => { setMenuOpen(false); demo(); }} className="mt-1 block w-full rounded-xl px-4 py-3 text-left text-base font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700">Sign in / Live demo</button>
            <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("mobile-menu")} className="flex items-center gap-2 rounded-xl px-4 py-3 text-base font-semibold text-blue-700 hover:bg-blue-50"><Mail size={16} aria-hidden="true" /> {CONTACT_EMAIL}</a>
          </nav>
        )}
      </header>

      <main id="top">
        {/* Hero — vibrant gradient mesh */}
        <section className="relative overflow-hidden bg-gradient-to-br from-blue-50 via-violet-50 to-rose-50">
          <div className="pointer-events-none absolute inset-0" aria-hidden="true"
            style={{ backgroundImage: "radial-gradient(rgba(124,58,237,0.14) 1px, transparent 1px)", backgroundSize: "26px 26px" }} />
          <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-blue-400/25 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-20 top-10 h-80 w-80 rounded-full bg-rose-400/25 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-12 pt-12 sm:px-6 lg:grid-cols-2 lg:pb-16 lg:pt-16">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: "easeOut" }}>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-xs font-bold text-violet-700 shadow-sm ring-1 ring-violet-200 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> For agencies &amp; multi-brand teams
              </p>
              <h1 className="mt-6 text-[44px] font-extrabold leading-[1.04] tracking-tight text-slate-900 sm:text-6xl">
                Run every brand.<br />Publish everywhere.<br />
                <span className="bg-gradient-to-r from-blue-600 via-violet-600 to-rose-500 bg-clip-text text-transparent">Zero tool-juggling.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
                One friendly workspace for social publishing, WhatsApp &amp; email, an AI studio that writes in your brand&apos;s voice, CRM and revenue tracking — so your team spends time creating, not stitching tools together.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button onClick={getStarted} className={`inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 px-7 py-3.5 text-base font-bold text-white shadow-xl shadow-blue-600/35 transition hover:brightness-110 ${focusRing}`}>Create your workspace <ArrowRight className="h-4 w-4" /></button>
                <button onClick={demo} className={`inline-flex items-center gap-2 rounded-full bg-white/90 px-7 py-3.5 text-base font-bold text-slate-800 shadow-md ring-1 ring-slate-200 backdrop-blur transition hover:text-violet-700 hover:ring-violet-300 ${focusRing}`}>See the live demo</button>
              </div>
              <ul className="mt-7 space-y-2 text-sm font-medium text-slate-700">
                {["Workspace ready in about 10 seconds — no setup calls", "No technical skills needed — AI writes in your brand voice", "Your approval before anything publishes"].map((t) => (
                  <li key={t} className="flex items-center gap-2.5"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm"><Check className="h-3 w-3" aria-hidden="true" /></span> {t}</li>
                ))}
              </ul>
              <p className="mt-5 text-sm text-slate-600">
                Prefer email?{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("hero")} className={`inline-flex items-center gap-1 rounded font-bold text-blue-700 hover:text-blue-800 ${focusRing}`}><Mail className="h-3.5 w-3.5" aria-hidden="true" /> {CONTACT_EMAIL}</a>
              </p>
            </motion.div>

            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.65, ease: "easeOut" }}
              className="overflow-hidden rounded-[2rem] bg-[#060913] shadow-2xl shadow-violet-900/30 ring-1 ring-violet-300/30">
              <div className="flex items-center justify-between px-5 pb-1 pt-4">
                <p className="flex items-center gap-2 font-mono text-[11px] font-bold text-blue-300"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" /> LIVE 3D · OMNIBRAND ORBIT</p>
                <p className="font-mono text-[11px] text-slate-500">move mouse to tilt</p>
              </div>
              <OrbitScene />
              <p className="px-5 pb-5 text-center font-mono text-[11px] leading-relaxed text-slate-500">One brand at the centre — every channel orbiting the same workspace.</p>
            </motion.div>
          </div>

          <div className="relative mx-auto max-w-6xl px-4 pb-12 sm:px-6">
            <div className="rounded-3xl bg-white/80 px-5 py-5 shadow-lg shadow-violet-600/10 ring-1 ring-white backdrop-blur">
              <p className="text-center text-xs font-bold text-slate-500">Publish &amp; engage across</p>
              <ul className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                {CHANNEL_PILLS.map((c) => (
                  <li key={c.label} className={`rounded-full px-4 py-2 text-sm font-bold ring-1 ${c.cls}`}>{c.label}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Features — colorful tinted cards */}
        <section id="features" className={shell}>
          <p className="text-sm font-extrabold text-violet-700">Why teams switch</p>
          <h2 className={`${h2} mt-2`}>Everything you need, <span className="bg-gradient-to-r from-blue-600 to-rose-500 bg-clip-text text-transparent">already built in</span></h2>
          <p className={intro}>No more paying for five tools that don&apos;t talk to each other. These four capabilities share the same brand kit, contacts and data.</p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <article key={f.title} className={`rounded-[2rem] border-2 bg-gradient-to-br p-7 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl ${f.card}`}>
                <span className={`flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-lg ${f.iconCls}`} style={{ width: 52, height: 52 }}><f.icon className="h-6 w-6" aria-hidden="true" /></span>
                <h3 className="mt-4 text-xl font-extrabold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{f.desc}</p>
                <div className="mt-5 flex flex-wrap gap-2" aria-hidden="true">
                  {f.chips.map(([label, cls]) => (
                    <span key={label} className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold ${cls}`}>{label}</span>
                  ))}
                </div>
              </article>
            ))}
          </div>

          <h3 className="mt-16 text-2xl font-extrabold tracking-tight text-slate-900">Your workspace, module by module</h3>
          <p className="mt-2 max-w-2xl text-slate-600">Ten connected areas — click any card to open it in the live demo.</p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {PRODUCT_MODULES.map((mod, i) => {
              const Icon = MODULE_ICONS[i % MODULE_ICONS.length];
              const tint = MODULE_TINTS[i % MODULE_TINTS.length];
              const [grad, textCls, bgCls] = tint.split(" ");
              return (
                <article key={mod.route} className={`group relative flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl ${bgCls}`}>
                  <span className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${grad}`} aria-hidden="true" />
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-md transition group-hover:scale-110 ${grad}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <h4 className="mt-3 font-extrabold text-slate-900">{mod.name}</h4>
                  <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-600">{mod.blurb}</p>
                  <button onClick={() => { trackEvent("module_card_click", { module: mod.name }); getStarted(); }} className={`mt-4 inline-flex items-center gap-1 self-start rounded text-sm font-bold ${textCls} ${focusRing}`}>
                    Open in demo <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* How it works — gradient band */}
        <section id="how" className="scroll-mt-24 bg-gradient-to-br from-blue-700 via-violet-700 to-purple-800">
          <div className={shell}>
            <p className="text-sm font-extrabold text-amber-300">How it works</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-[40px] sm:leading-tight">From idea to scheduled post in five friendly steps</h2>
            <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-blue-100">The real Campaign Composer flow in the app — brand first, AI second, your approval before anything goes out.</p>
            <ol className="relative mt-12 grid gap-5 md:grid-cols-5">
              <span className="absolute left-0 right-0 top-5 hidden h-0.5 bg-white/25 md:block" aria-hidden="true" />
              {COMPOSER_STEPS.map((s, i) => (
                <li key={s.title} className="relative rounded-3xl bg-white p-5 shadow-lg transition hover:-translate-y-1">
                  <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-rose-500 font-mono text-sm font-bold text-white shadow-md ring-4 ring-violet-700">{i + 1}</span>
                  <h3 className="mt-3 font-extrabold text-slate-900">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{s.desc}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 flex items-center gap-2 text-sm font-medium text-blue-100"><CalendarClock className="h-4 w-4 text-amber-300" aria-hidden="true" /> Schedule it and forget it — due posts publish automatically, even after a restart.</p>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-24 bg-gradient-to-b from-violet-50 to-[#F8FAFC]">
          <div className={shell}>
            <p className="text-center text-sm font-extrabold text-violet-700">Pricing</p>
            <h2 className="mt-2 text-center text-3xl font-extrabold tracking-tight text-slate-900 sm:text-[40px]">Simple pricing, <span className="bg-gradient-to-r from-blue-600 to-rose-500 bg-clip-text text-transparent">room to grow</span></h2>
            <p className="mx-auto mt-4 max-w-xl text-center text-[17px] leading-relaxed text-slate-600">Start with one brand. Upgrade when your clients do. Every plan includes the full composer and safe, separated workspaces.</p>
            <div className="mt-8 flex items-center justify-center gap-3" role="group" aria-label="Billing period">
              <span className={`text-sm font-bold ${!annual ? "text-slate-900" : "text-slate-400"}`}>Monthly</span>
              <button onClick={() => setAnnual((v) => !v)} aria-pressed={annual} aria-label="Toggle annual billing" className={`relative h-7 rounded-full transition focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${annual ? "bg-gradient-to-r from-blue-600 to-violet-600" : "bg-slate-300"}`} style={{ width: 52 }}>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${annual ? "left-[26px]" : "left-1"}`} />
              </button>
              <span className={`text-sm font-bold ${annual ? "text-slate-900" : "text-slate-400"}`}>Annual <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">2 months free</span></span>
            </div>
            <div className="mt-10 grid items-stretch gap-5 lg:grid-cols-3">
              {PRICING_TIERS.map((tier) => (
                <article key={tier.name}
                  className={tier.highlighted
                    ? "relative flex flex-col rounded-[2rem] bg-gradient-to-br from-blue-600 via-violet-600 to-rose-500 p-7 text-white shadow-2xl shadow-violet-600/40 transition duration-300 hover:-translate-y-1 lg:-my-3 lg:py-10"
                    : "relative flex flex-col rounded-[2rem] border border-slate-200 bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-violet-300 hover:shadow-lg"}>
                  {tier.highlighted && <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-900 shadow-md">Most popular</span>}
                  <h3 className={`text-lg font-extrabold ${tier.highlighted ? "text-white" : "text-slate-900"}`}>{tier.name}</h3>
                  <p className={`mt-1.5 min-h-[42px] text-sm leading-relaxed ${tier.highlighted ? "text-blue-100" : "text-slate-500"}`}>{tier.tagline}</p>
                  <p className="mt-4 flex items-baseline gap-1.5">
                    <span className={`text-5xl font-extrabold tracking-tight ${tier.highlighted ? "text-white" : "text-slate-900"}`}>${annual ? tier.monthly * 10 : tier.monthly}</span>
                    <span className={`text-sm font-semibold ${tier.highlighted ? "text-blue-100" : "text-slate-500"}`}>{annual ? "/ year" : "/ month"}</span>
                  </p>
                  <p className={`mt-1 font-mono text-[11px] ${tier.highlighted ? "text-blue-200" : "text-slate-400"}`}>{annual ? `≈ $${tier.monthly}/mo billed yearly` : "billed monthly · cancel anytime"}</p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {tier.features.map((f) => (
                      <li key={f} className={`flex gap-2.5 text-sm leading-relaxed ${tier.highlighted ? "text-white" : "text-slate-700"}`}>
                        <Check className={`mt-0.5 h-4 w-4 shrink-0 ${tier.highlighted ? "text-amber-300" : "text-emerald-600"}`} aria-hidden="true" /> {f}
                      </li>
                    ))}
                  </ul>
                  <button onClick={() => { trackEvent("pricing_cta_click", { plan: tier.name.toLowerCase(), annual }); if (tier.name === "Enterprise") { window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("OmniBrand Enterprise enquiry")}`; } else getStarted(); }}
                    className={`mt-7 w-full rounded-full py-3.5 font-bold transition ${focusRing} ${tier.highlighted ? "bg-white text-violet-700 shadow-xl hover:bg-violet-50" : "border border-slate-300 bg-white text-slate-800 hover:border-violet-400 hover:text-violet-700"}`}>{tier.cta}</button>
                </article>
              ))}
            </div>
            <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-relaxed text-slate-500">Growth at $99/mo replaces the previous single Enterprise Pro plan. Starter &amp; Enterprise prices are proposed launch pricing for final confirmation; online billing arrives with roadmap Phase 5. Until then, evaluate via a workspace or the planned 14-day sandbox (1 brand, 1,000 AI credits).</p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-24 border-y border-slate-200 bg-white">
          <div className={shell}>
            <p className="text-sm font-extrabold text-violet-700">FAQ</p>
            <h2 className={`${h2} mt-2`}>Questions, answered plainly</h2>
            <div className="mt-10 grid gap-4 lg:grid-cols-2">
              {FAQS.map((item, i) => (
                <div key={item.q} className={`self-start overflow-hidden rounded-3xl border bg-white shadow-sm transition ${openFaq === i ? "border-violet-400 ring-4 ring-violet-100" : "border-slate-200 hover:border-violet-300"}`}>
                  <button onClick={() => { setOpenFaq(openFaq === i ? null : i); trackEvent("faq_open", { index: i }); }} aria-expanded={openFaq === i}
                    className={`flex w-full items-center justify-between gap-4 rounded px-6 py-5 text-left font-bold text-slate-900 ${focusRing}`}>
                    <span>{item.q}</span>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${openFaq === i ? "bg-gradient-to-br from-blue-600 to-violet-600 text-white" : "bg-violet-50 text-violet-600"}`} aria-hidden="true">
                      <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${openFaq === i ? "rotate-180" : ""}`} />
                    </span>
                  </button>
                  {openFaq === i && <p className="border-t border-violet-100 px-6 py-5 leading-relaxed text-slate-600">{item.a}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Contact */}
        <section id="contact" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 lg:py-20">
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-blue-700 via-violet-700 to-rose-600 px-6 py-14 text-center shadow-2xl shadow-violet-900/30 sm:px-12">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(560px_260px_at_50%_0%,rgba(255,255,255,0.22),transparent)]" aria-hidden="true" />
            <div className="relative">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-white/15 text-white ring-1 ring-white/30"><Mail className="h-7 w-7" aria-hidden="true" /></span>
              <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Talk to a human</h2>
              <p className="mx-auto mt-3 max-w-xl text-[17px] leading-relaxed text-blue-100">Questions about plans, agency onboarding, or fitting OmniBrand around your channels? Email us — or tap the robot in the corner; it loves to help.</p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("contact-section")} className={`inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 font-bold text-violet-700 shadow-xl transition hover:bg-violet-50 ${focusRing}`}><Mail className="h-4 w-4" aria-hidden="true" /> {CONTACT_EMAIL} <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>
                <button onClick={getStarted} className={`inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-7 py-3.5 font-bold text-white transition hover:bg-white/20 ${focusRing}`}>Or create a workspace <ArrowRight className="h-4 w-4" /></button>
              </div>
              <p className="mt-5 font-mono text-[11px] text-blue-200">Agencies: mention how many client brands you manage. Replies during business hours.</p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer — light & readable (owner: was totally dark, hard to see).
          White background, dark text; only the thin gradient strip stays colourful. */}
      <footer className="border-t border-slate-200 bg-white text-slate-600">
        <div className="h-1.5 bg-gradient-to-r from-blue-500 via-violet-500 to-rose-500" aria-hidden="true" />
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <a href="#top" className={`inline-flex items-center gap-2.5 rounded-lg ${focusRing}`} aria-label="OmniBrand OS — back to top">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 via-violet-500 to-rose-500 shadow-md shadow-violet-600/25"><ShieldCheck className="h-5 w-5 text-white" /></span>
              <span className="leading-none"><span className="block text-[17px] font-extrabold tracking-tight text-slate-900">OmniBrand</span><span className="mt-0.5 block text-[11px] font-semibold text-slate-500">Marketing OS</span></span>
            </a>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-slate-600">The unified AI-powered marketing &amp; customer-engagement platform. Create once. Publish everywhere. Engage intelligently. Measure everything.</p>
            <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("footer")} className={`mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-600/30 transition hover:brightness-110 ${focusRing}`}><Mail className="h-4 w-4" aria-hidden="true" /> {CONTACT_EMAIL}</a>
            <p className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-500"><Globe className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" /> Next.js 14 · TypeScript · Supabase + Prisma · Docker</p>
          </div>
          <nav aria-label="Product">
            <h3 className="text-sm font-extrabold text-slate-900">Product</h3>
            <ul className="mt-4 space-y-2.5 text-[15px] font-medium text-slate-600">
              <li><a href="#features" className={`rounded hover:text-blue-700 ${focusRing}`}>Features</a></li>
              <li><a href="#how" className={`rounded hover:text-violet-700 ${focusRing}`}>How it works</a></li>
              <li><a href="#pricing" className={`rounded hover:text-rose-600 ${focusRing}`}>Pricing</a></li>
              <li><a href="#faq" className={`rounded hover:text-blue-700 ${focusRing}`}>FAQ</a></li>
              <li><button onClick={demo} className={`rounded text-left hover:text-violet-700 ${focusRing}`}>Live demo / sign in</button></li>
            </ul>
          </nav>
          <nav aria-label="Company">
            <h3 className="text-sm font-extrabold text-slate-900">Company</h3>
            <ul className="mt-4 space-y-2.5 text-[15px] font-medium text-slate-600">
              <li><a href="#contact" className={`rounded hover:text-blue-700 ${focusRing}`}>Contact us</a></li>
              <li><a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("footer")} className={`rounded font-semibold text-blue-700 hover:text-blue-800 ${focusRing}`}>Email: {CONTACT_EMAIL}</a></li>
              <li><a href="#faq" className={`rounded hover:text-violet-700 ${focusRing}`}>Help &amp; FAQ</a></li>
              <li><button onClick={getStarted} className={`rounded text-left hover:text-rose-600 ${focusRing}`}>Create a workspace</button></li>
              <li><a href="#top" className={`rounded hover:text-blue-700 ${focusRing}`}>Back to top ↑</a></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-slate-200 bg-slate-50">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs font-medium text-slate-500 sm:px-6">
            <p>© 2026 OmniBrand OS. All rights reserved.</p>
            <p className="font-mono text-[11px]">Vibrant landing v6 · light footer · pricing tiers proposed — confirm before billing</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
