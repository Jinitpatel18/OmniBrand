"use client";

/**
 * OmniBrand OS landing page — v7 GEN-Z 3D (2026-12-21).
 *
 * Re-skin of v6-vibrant for a bolder, more aesthetic look aimed at
 * agencies, creators and multi-brand teams:
 * - Dark "midnight" surface with violet / hot-pink / amber / cyan
 *   gradients, glass cards, glow lifts, grid backdrop and aurora blobs.
 * - Rebuilt 3D hero scene (OrbitScene v7 "Social Orbit"): rotating brand
 *   cube, orbiting social post cards, floating phone preview, KPI pill.
 * - Bento feature grid, channel marquee, module map, 5-step flow,
 *   pricing, FAQ, contact and footer — all original copy, links and
 *   analytics events preserved.
 *
 * Colour note: only literal hex classes are used (never Tailwind's
 * `text-white` / `bg-slate-*` palette classes) so the global light-mode
 * override block in globals.css never fights this dark surface.
 */

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  Flame,
  Globe,
  KeyRound,
  Layers,
  Mail,
  Megaphone,
  Menu,
  Palette,
  Play,
  Radio,
  Rocket,
  ShieldCheck,
  Sparkles,
  Star,
  Users2,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { OrbitScene } from "./OrbitScene";
import { GlobeBackdrop } from "./GlobeBackdrop";
import { BrandMark } from "@/components/brand/BrandMark";
import { CONTACT_EMAIL, PRICING_TIERS, PRODUCT_MODULES, trackEvent } from "@/lib/landing/project-data";

interface LandingPageProps {
  onGetStarted?: () => void;
  onViewDemo?: () => void;
}

/* ------------------------------------------------------------------ */
/* Static content                                                      */
/* ------------------------------------------------------------------ */

const MODULE_ICONS: LucideIcon[] = [Palette, Zap, Megaphone, Radio, Bot, Users2, BarChart3, Globe, Workflow, Layers];

const MODULE_TINTS = [
  { from: "#4f7cff", to: "#22d3ee", text: "#93c5fd" },
  { from: "#ff2d95", to: "#fb7185", text: "#fda4af" },
  { from: "#8b5cf6", to: "#d946ef", text: "#d8b4fe" },
  { from: "#10b981", to: "#2dd4bf", text: "#6ee7b7" },
  { from: "#f59e0b", to: "#fb923c", text: "#fcd34d" },
];

const MARQUEE: { label: string; color: string }[] = [
  { label: "Facebook", color: "#4F7CFF" },
  { label: "Instagram", color: "#FF2D95" },
  { label: "WhatsApp", color: "#25D366" },
  { label: "Email", color: "#FFB84D" },
  { label: "SMS & RCS", color: "#A78BFA" },
  { label: "LinkedIn", color: "#38BDF8" },
  { label: "SEO & GEO", color: "#C8FF3D" },
  { label: "AI Studio", color: "#F472B6" },
  { label: "CRM", color: "#22D3EE" },
  { label: "Analytics", color: "#FF8A3D" },
  { label: "Automation", color: "#8B5CF6" },
];

const NAV = [
  { label: "Features", href: "#features" },
  { label: "Modules", href: "#modules" },
  { label: "How it works", href: "#how" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
  { label: "Contact", href: "#contact" },
];

const STATS = [
  { value: "10", label: "connected product modules" },
  { value: "8", label: "channels from one workspace" },
  { value: "~10s", label: "to spin up your workspace" },
  { value: "4", label: "revenue attribution models" },
];

const COMPOSER_STEPS = [
  { title: "Pick the brand", desc: "Loads that brand's kit — colours, fonts, tone, audience, do-not-say list." },
  { title: "Choose platform", desc: "Native cards per network, sized correctly for every surface." },
  { title: "Create with AI", desc: "Copy, hashtags and visuals that inherit your brand voice — rate-limited and credit-metered." },
  { title: "Preview & approve", desc: "See the exact payload; approve or request revisions before anything sends." },
  { title: "Schedule & publish", desc: "Post now or schedule. Jobs persist safely and publish due — restarts lose nothing." },
];

const FEATURES: {
  Icon: LucideIcon;
  from: string;
  to: string;
  tag: string;
  title: string;
  desc: string;
  chips: string[];
}[] = [
  {
    Icon: ShieldCheck,
    from: "#4f7cff",
    to: "#22d3ee",
    tag: "Safe by default",
    title: "Safe sending, automatically",
    desc: "Before any WhatsApp, SMS or social message goes out, OmniBrand checks consent, the 24-hour customer window and template approval. Anything risky is blocked before it can cause a problem.",
    chips: ["Consent verified — send", "Window expired — blocked", "Template approval checked"],
  },
  {
    Icon: Sparkles,
    from: "#8b5cf6",
    to: "#ff2d95",
    tag: "Brand-aware AI",
    title: "AI that sounds like you",
    desc: "Every caption, hashtag set and visual automatically inherits your brand colours, tone of voice and audience. Approve it in the 5-step composer, then schedule — done. No writing skills needed.",
    chips: ["Brand colours applied", "Tone of voice applied", "Human approval first"],
  },
  {
    Icon: Users2,
    from: "#f59e0b",
    to: "#ff2d95",
    tag: "Multi-brand",
    title: "Every client brand, safely separated",
    desc: "Organisation → Workspace → Brand isolation is enforced in the login layer and in every database query. Client A's data can never appear in Client B's workspace.",
    chips: ["Separate logins & roles", "6 roles, Owner → Viewer"],
  },
  {
    Icon: KeyRound,
    from: "#10b981",
    to: "#c8ff3d",
    tag: "Never lose a post",
    title: "Publishing that never loses a post",
    desc: "Scheduled posts are stored safely in the database and published by a background worker — even if the server restarts. No duplicates, encrypted channel tokens, and a full audit trail.",
    chips: ["No duplicate posts", "Encrypted tokens", "Audit trail"],
  },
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

/* ------------------------------------------------------------------ */
/* Shared style tokens                                                 */
/* ------------------------------------------------------------------ */

const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#c4b5fd]/60";
const shell = "mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6 sm:py-24";
const sectionTag =
  "inline-flex items-center gap-2 rounded-full border border-[#ffffff1a] bg-[#ffffff08] px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#c4b5fd]";
const h2Cls = "mt-4 text-3xl font-extrabold tracking-[-0.03em] text-[#f6f3ff] sm:text-5xl sm:leading-[1.04]";
const introCls = "mt-4 max-w-2xl text-[17px] leading-relaxed text-[#b9b6d4]";
const primaryBtn =
  "group inline-flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#8b5cf6,#ff2d95_55%,#ff8a3d)] font-extrabold text-[#ffffff] shadow-[0_18px_50px_-16px_rgba(255,45,149,0.9)] transition hover:-translate-y-0.5 hover:brightness-110";
const ghostBtn =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[#ffffff24] bg-[#ffffff0a] font-bold text-[#f6f3ff] backdrop-blur transition hover:border-[#c4b5fd]/70 hover:bg-[#ffffff14]";

export const LandingPage = ({ onGetStarted, onViewDemo }: LandingPageProps) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [annual, setAnnual] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const getStarted = () => { trackEvent("hero_cta_click", { cta: "get_started" }); onGetStarted?.(); };
  const demo = () => { trackEvent("hero_cta_click", { cta: "demo" }); onViewDemo?.(); };
  const mailTo = (where: string) => trackEvent(where === "footer" ? "footer_email_click" : "contact_cta_click", { where });

  useEffect(() => { trackEvent("landing_view", { page: "landing" }); }, []);

  return (
    <div className="lp-root relative min-h-screen overflow-x-hidden antialiased selection:bg-[#ff2d95] selection:text-[#ffffff]">
      {/* Fixed 3D Earth background — appears only after the hero scrolls away */}
      <GlobeBackdrop />

      {/* ============================== HEADER ============================== */}
      <header className="sticky top-0 z-40 border-b border-[#ffffff0d] bg-[#06060f]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-4 sm:px-6">
          <a href="#top" className={`flex items-center gap-2.5 rounded-xl ${focusRing}`} aria-label="OmniBrand OS — back to top">
            <BrandMark className="h-10 w-10" />
            <span className="leading-none">
              <span className="block text-[17px] font-extrabold tracking-tight text-[#f6f3ff]">OmniBrand</span>
              <span className="mt-1 block font-mono text-[9px] font-bold uppercase tracking-[0.22em] text-[#c4b5fd]">Marketing OS</span>
            </span>
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Page sections">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className={`rounded-full px-3.5 py-2 text-sm font-semibold text-[#b9b6d4] transition hover:bg-[#ffffff0c] hover:text-[#ffffff] ${focusRing}`}>
                {n.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              onClick={() => mailTo("header")}
              aria-label={`Email us at ${CONTACT_EMAIL}`}
              className={`hidden rounded-full border border-[#ffffff1f] bg-[#ffffff08] p-2.5 text-[#c4b5fd] transition hover:border-[#c4b5fd]/60 hover:text-[#ffffff] sm:block ${focusRing}`}
            >
              <Mail size={17} aria-hidden="true" />
            </a>
            <button onClick={demo} className={`hidden rounded-full px-4 py-2.5 text-sm font-bold text-[#d9d6ef] transition hover:bg-[#ffffff0c] hover:text-[#ffffff] sm:block ${focusRing}`}>
              Sign in
            </button>
            <button onClick={getStarted} className={`${primaryBtn} px-5 py-2.5 text-sm ${focusRing}`}>
              Get started
            </button>
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className={`rounded-full border border-[#ffffff1f] bg-[#ffffff08] p-2.5 text-[#f6f3ff] lg:hidden ${focusRing}`}
            >
              {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-[#ffffff0f] bg-[#080814] px-4 py-3 lg:hidden" aria-label="Mobile sections">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} className="block rounded-xl px-4 py-3 text-base font-semibold text-[#e4dcff] hover:bg-[#ffffff0c] hover:text-[#ffffff]">
                {n.label}
              </a>
            ))}
            <button onClick={() => { setMenuOpen(false); demo(); }} className="mt-1 block w-full rounded-xl px-4 py-3 text-left text-base font-semibold text-[#e4dcff] hover:bg-[#ffffff0c] hover:text-[#ffffff]">
              Sign in / Live demo
            </button>
            <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("mobile-menu")} className="flex items-center gap-2 rounded-xl px-4 py-3 text-base font-semibold text-[#c8ff3d] hover:bg-[#ffffff0c]">
              <Mail size={16} aria-hidden="true" /> {CONTACT_EMAIL}
            </a>
          </nav>
        )}
      </header>

      <main id="top" className="relative z-10">
        {/* ============================== HERO ============================== */}
        <section data-lp-hero className="relative overflow-hidden bg-[#06060f]">
          <div className="lp-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
          <div className="lp-blob pointer-events-none absolute -left-32 -top-28 h-[440px] w-[440px] rounded-full bg-[#8b5cf6]/35 blur-[110px]" aria-hidden="true" />
          <div className="lp-blob lp-blob-slow pointer-events-none absolute -right-28 top-6 h-[480px] w-[480px] rounded-full bg-[#ff2d95]/25 blur-[120px]" aria-hidden="true" />
          <div className="lp-blob pointer-events-none absolute bottom-0 left-1/3 h-[320px] w-[320px] rounded-full bg-[#22d3ee]/20 blur-[110px]" aria-hidden="true" />

          <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-12 sm:px-6 lg:pb-12 lg:pt-16">
            <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr]">
              <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: "easeOut" }}>
                <p className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#ffffff1a] bg-[#ffffff0a] px-3.5 py-1.5 text-xs font-bold text-[#e4dcff] backdrop-blur">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#c8ff3d]" aria-hidden="true" /> AI-powered marketing OS
                  </span>
                  <span className="hidden h-3 w-px bg-[#ffffff26] sm:block" aria-hidden="true" />
                  <span className="text-[#a6a3c2]">for agencies &amp; multi-brand teams</span>
                </p>

                <h1 className="mt-6 text-[42px] font-extrabold leading-[0.98] tracking-[-0.035em] text-[#f6f3ff] sm:text-6xl xl:text-[72px]">
                  Run every brand.
                  <br />
                  Publish everywhere.
                  <br />
                  <span className="lp-gradient-text lp-shine">Make it iconic.</span>
                </h1>

                <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#b9b6d4]">
                  One friendly workspace for social publishing, WhatsApp &amp; email, an AI studio that writes in your brand&apos;s voice, CRM and revenue tracking — so your team spends time creating, not stitching tools together.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button onClick={getStarted} className={`${primaryBtn} px-7 py-4 text-base ${focusRing}`}>
                    Create your workspace
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                  <button onClick={demo} className={`${ghostBtn} px-7 py-4 text-base ${focusRing}`}>
                    <Play className="h-4 w-4 text-[#c8ff3d]" aria-hidden="true" /> See the live demo
                  </button>
                </div>

                <ul className="mt-7 space-y-2.5 text-sm font-medium text-[#d9d6ef]">
                  {[
                    "Workspace ready in about 10 seconds — no setup calls",
                    "No technical skills needed — AI writes in your brand voice",
                    "Your approval before anything publishes",
                  ].map((t) => (
                    <li key={t} className="flex items-center gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#c8ff3d] text-[#0a0a14]">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>

                <p className="mt-6 text-sm text-[#a6a3c2]">
                  Prefer email?{" "}
                  <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("hero")} className={`inline-flex items-center gap-1 rounded font-bold text-[#c8ff3d] hover:text-[#ffffff] ${focusRing}`}>
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" /> {CONTACT_EMAIL}
                  </a>
                </p>
              </motion.div>

              {/* 3D hero showcase */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.65, ease: "easeOut", delay: 0.08 }}
                className="relative"
              >
                <div className="pointer-events-none absolute -inset-4 rounded-[3rem] bg-[linear-gradient(120deg,#8b5cf6,#ff2d95,#22d3ee)] opacity-25 blur-3xl" aria-hidden="true" />
                <div className="relative overflow-hidden rounded-[2.5rem] border border-[#ffffff1f] bg-[linear-gradient(165deg,#100c26,#07060f_55%,#160a22)] p-1.5 shadow-[0_40px_120px_-45px_rgba(139,92,246,0.95)]">
                  <div className="overflow-hidden rounded-[2.1rem] border border-[#ffffff0d] bg-[#07060f]/85">
                    <div className="flex items-center justify-between px-5 pb-1 pt-4">
                      <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#c8ff3d]" aria-hidden="true" /> Live 3D · Social Orbit
                      </p>
                      <p className="font-mono text-[10px] text-[#7c7996]">move mouse to tilt</p>
                    </div>
                    <OrbitScene />
                    <p className="px-5 pb-5 text-center font-mono text-[10px] leading-relaxed text-[#8b88a8]">
                      One brand at the centre — every channel, post and metric orbiting the same workspace.
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Stats strip */}
            <div className="relative mt-14 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STATS.map((s) => (
                <div key={s.label} className="lp-glass rounded-2xl px-5 py-4">
                  <p className="text-3xl font-extrabold tracking-tight text-[#f6f3ff]">{s.value}</p>
                  <p className="mt-1 text-xs leading-snug text-[#a6a3c2]">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Channel marquee */}
          <div className="relative mt-8 border-y border-[#ffffff0d] bg-[#ffffff04] py-5">
            <p className="mb-3.5 text-center font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#8b88a8]">
              Publish &amp; engage across
            </p>
            <div className="lp-marquee">
              <div className="lp-marquee-track">
                {[0, 1].map((half) => (
                  <ul key={half} className="flex shrink-0 items-center gap-3 pr-3" aria-hidden={half === 1}>
                    {MARQUEE.map((c) => (
                      <li key={c.label} className="flex shrink-0 items-center gap-2 rounded-full border border-[#ffffff14] bg-[#ffffff06] px-4 py-2 text-sm font-bold text-[#e9e6ff]">
                        <span className="h-2 w-2 rounded-full" style={{ background: c.color, boxShadow: `0 0 10px ${c.color}` }} aria-hidden="true" />
                        {c.label}
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ============================== FEATURES ============================== */}
        <section id="features" className={shell}>
          <div className="max-w-3xl">
            <span className={sectionTag}>
              <Flame className="h-3.5 w-3.5 text-[#ff2d95]" aria-hidden="true" /> Why teams switch
            </span>
            <h2 className={h2Cls}>
              Everything you need, <span className="lp-gradient-text">already built in</span>
            </h2>
            <p className={introCls}>
              No more paying for five tools that don&apos;t talk to each other. These four capabilities share the same brand kit, contacts and data.
            </p>
          </div>

          <div className="mt-12 grid gap-5 lg:grid-cols-3">
            {FEATURES.map((f, i) => {
              const Icon = f.Icon;
              const span = i === 0 || i === 3 ? "lg:col-span-2" : "lg:col-span-1";
              return (
                <motion.article
                  key={f.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.5, delay: i * 0.06, ease: "easeOut" }}
                  className={`lp-glass lp-lift group relative overflow-hidden rounded-[2rem] p-7 ${span}`}
                >
                  <span className="pointer-events-none absolute right-5 top-2 font-mono text-6xl font-black text-[#ffffff08]" aria-hidden="true">
                    0{i + 1}
                  </span>
                  <span
                    className="flex h-12 w-12 items-center justify-center rounded-2xl text-[#0a0a14] shadow-lg transition group-hover:scale-110"
                    style={{ background: `linear-gradient(135deg, ${f.from}, ${f.to})` }}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <p className="mt-5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#c4b5fd]">{f.tag}</p>
                  <h3 className="mt-2 text-2xl font-extrabold tracking-tight text-[#f6f3ff]">{f.title}</h3>
                  <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#b9b6d4]">{f.desc}</p>
                  <div className="mt-5 flex flex-wrap gap-2" aria-hidden="true">
                    {f.chips.map((chip) => (
                      <span key={chip} className="inline-flex items-center gap-1.5 rounded-full border border-[#ffffff14] bg-[#ffffff06] px-3 py-1 font-mono text-[11px] font-bold text-[#d9d6ef]">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: f.to }} />
                        {chip}
                      </span>
                    ))}
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Module map */}
          <div id="modules" className="mt-24 scroll-mt-28">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className={sectionTag}>
                  <Layers className="h-3.5 w-3.5 text-[#22d3ee]" aria-hidden="true" /> Product map
                </span>
                <h3 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] text-[#f6f3ff] sm:text-4xl">
                  Your workspace, <span className="lp-gradient-text">module by module</span>
                </h3>
                <p className="mt-3 max-w-2xl text-[#b9b6d4]">Ten connected areas — click any card to open it in the live demo.</p>
              </div>
            </div>

            <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {PRODUCT_MODULES.map((mod, i) => {
                const Icon = MODULE_ICONS[i % MODULE_ICONS.length];
                const tint = MODULE_TINTS[i % MODULE_TINTS.length];
                return (
                  <article key={mod.route} className="lp-glass lp-lift group relative flex flex-col overflow-hidden rounded-3xl p-5">
                    <span className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${tint.from}, ${tint.to})` }} aria-hidden="true" />
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#0a0a14] transition group-hover:scale-110"
                      style={{ background: `linear-gradient(135deg, ${tint.from}, ${tint.to})`, boxShadow: `0 12px 30px -10px ${tint.from}` }}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h4 className="mt-4 text-[15px] font-extrabold text-[#f6f3ff]">{mod.name}</h4>
                    <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-[#a6a3c2]">{mod.blurb}</p>
                    <button
                      onClick={() => { trackEvent("module_card_click", { module: mod.name }); getStarted(); }}
                      className={`mt-4 inline-flex items-center gap-1 self-start rounded text-[13px] font-bold transition hover:brightness-125 ${focusRing}`}
                      style={{ color: tint.text }}
                    >
                      Open in demo <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============================== HOW IT WORKS ============================== */}
        <section id="how" className="scroll-mt-24 px-4 py-6 sm:px-6 sm:py-10">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2.5rem] border border-[#ffffff14] bg-[linear-gradient(135deg,#1d1247,#0b0a1f_48%,#2b0f2f)] p-7 sm:p-12">
            <div className="lp-blob pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#8b5cf6]/40 blur-[90px]" aria-hidden="true" />
            <div className="lp-blob lp-blob-slow pointer-events-none absolute -bottom-24 -right-20 h-72 w-72 rounded-full bg-[#ff2d95]/30 blur-[90px]" aria-hidden="true" />
            <div className="relative">
              <span className={sectionTag}>
                <Rocket className="h-3.5 w-3.5 text-[#c8ff3d]" aria-hidden="true" /> How it works
              </span>
              <h2 className={h2Cls}>
                From idea to scheduled post in <span className="lp-gradient-text">five friendly steps</span>
              </h2>
              <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-[#c9c5e6]">
                The real Campaign Composer flow in the app — brand first, AI second, your approval before anything goes out.
              </p>

              <ol className="relative mt-12 grid gap-4 md:grid-cols-5">
                <span
                  className="absolute left-8 right-8 top-[26px] hidden h-px bg-[linear-gradient(90deg,rgba(139,92,246,0.75),rgba(255,45,149,0.75),rgba(34,211,238,0.75))] md:block"
                  aria-hidden="true"
                />
                {COMPOSER_STEPS.map((s, i) => (
                  <li key={s.title} className="lp-glass lp-lift relative rounded-3xl p-5">
                    <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#8b5cf6,#ff2d95)] font-mono text-sm font-black text-[#ffffff] shadow-[0_0_26px_rgba(255,45,149,0.7)] ring-4 ring-[#0b0a1f]">
                      {i + 1}
                    </span>
                    <h3 className="mt-4 text-[15px] font-extrabold text-[#f6f3ff]">{s.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#a6a3c2]">{s.desc}</p>
                  </li>
                ))}
              </ol>

              <p className="mt-7 flex items-center gap-2 text-sm font-medium text-[#c4b5fd]">
                <CalendarClock className="h-4 w-4 text-[#c8ff3d]" aria-hidden="true" />
                Schedule it and forget it — due posts publish automatically, even after a restart.
              </p>
            </div>
          </div>
        </section>

        {/* ============================== PRICING ============================== */}
        <section id="pricing" className="relative scroll-mt-24">
          <div className={shell}>
            <div className="text-center">
              <span className={sectionTag}>
                <Star className="h-3.5 w-3.5 text-[#ffb84d]" aria-hidden="true" /> Pricing
              </span>
              <h2 className={h2Cls}>
                Simple pricing, <span className="lp-gradient-text">room to grow</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[17px] leading-relaxed text-[#b9b6d4]">
                Start with one brand. Upgrade when your clients do. Every plan includes the full composer and safe, separated workspaces.
              </p>

              <div className="mt-8 flex items-center justify-center gap-3" role="group" aria-label="Billing period">
                <span className={`text-sm font-bold ${!annual ? "text-[#f6f3ff]" : "text-[#7c7996]"}`}>Monthly</span>
                <button
                  onClick={() => setAnnual((v) => !v)}
                  aria-pressed={annual}
                  aria-label="Toggle annual billing"
                  className={`relative h-7 rounded-full transition focus:outline-none focus-visible:ring-4 focus-visible:ring-[#c4b5fd]/60 ${annual ? "bg-[linear-gradient(100deg,#8b5cf6,#ff2d95)]" : "bg-[#ffffff1f]"}`}
                  style={{ width: 52 }}
                >
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-[#ffffff] shadow transition-all ${annual ? "left-[26px]" : "left-1"}`} />
                </button>
                <span className={`text-sm font-bold ${annual ? "text-[#f6f3ff]" : "text-[#7c7996]"}`}>
                  Annual{" "}
                  <span className="ml-1 rounded-full bg-[#c8ff3d] px-2 py-0.5 text-[11px] font-black text-[#0a0a14]">2 months free</span>
                </span>
              </div>
            </div>

            <div className="mt-12 grid items-stretch gap-5 lg:grid-cols-3">
              {PRICING_TIERS.map((tier) => (
                <article
                  key={tier.name}
                  className={
                    tier.highlighted
                      ? "relative flex flex-col rounded-[2.25rem] border-[1.5px] border-transparent p-7 shadow-[0_34px_100px_-36px_rgba(255,45,149,0.85)] lg:-my-4 lg:py-11"
                      : "lp-glass lp-lift relative flex flex-col rounded-[2.25rem] p-7"
                  }
                  style={
                    tier.highlighted
                      ? {
                          background:
                            "linear-gradient(165deg, #1b1238, #100a24 60%, #24102b) padding-box, linear-gradient(135deg, #8b5cf6, #ff2d95 50%, #ffb84d) border-box",
                        }
                      : undefined
                  }
                >
                  {tier.highlighted && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 -rotate-3 whitespace-nowrap rounded-full bg-[#c8ff3d] px-4 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#0a0a14] shadow-[0_8px_24px_-8px_rgba(200,255,61,0.9)]">
                      Most popular
                    </span>
                  )}
                  <h3 className="text-lg font-extrabold text-[#f6f3ff]">{tier.name}</h3>
                  <p className="mt-1.5 min-h-[42px] text-sm leading-relaxed text-[#a6a3c2]">{tier.tagline}</p>
                  <p className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-5xl font-extrabold tracking-tight text-[#f6f3ff]">${annual ? tier.monthly * 10 : tier.monthly}</span>
                    <span className="text-sm font-semibold text-[#a6a3c2]">{annual ? "/ year" : "/ month"}</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#8b88a8]">
                    {annual ? `≈ $${tier.monthly}/mo billed yearly` : "billed monthly · cancel anytime"}
                  </p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {tier.features.map((f) => (
                      <li key={f} className="flex gap-2.5 text-sm leading-relaxed text-[#d9d6ef]">
                        <Check className={`mt-0.5 h-4 w-4 shrink-0 ${tier.highlighted ? "text-[#c8ff3d]" : "text-[#34d399]"}`} aria-hidden="true" /> {f}
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => {
                      trackEvent("pricing_cta_click", { plan: tier.name.toLowerCase(), annual });
                      if (tier.name === "Enterprise") {
                        window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("OmniBrand Enterprise enquiry")}`;
                      } else getStarted();
                    }}
                    className={`mt-7 w-full rounded-full py-3.5 font-bold transition ${focusRing} ${
                      tier.highlighted
                        ? "bg-[#c8ff3d] text-[#0a0a14] shadow-[0_14px_44px_-14px_rgba(200,255,61,0.9)] hover:brightness-105"
                        : "border border-[#ffffff26] bg-[#ffffff0a] text-[#f6f3ff] hover:border-[#c4b5fd] hover:bg-[#ffffff14]"
                    }`}
                  >
                    {tier.cta}
                  </button>
                </article>
              ))}
            </div>

            <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-relaxed text-[#8b88a8]">
              Growth at $99/mo replaces the previous single Enterprise Pro plan. Starter &amp; Enterprise prices are proposed launch pricing for final confirmation; online billing arrives with roadmap Phase 5. Until then, evaluate via a workspace or the planned 14-day sandbox (1 brand, 1,000 AI credits).
            </p>
          </div>
        </section>

        {/* ============================== FAQ ============================== */}
        <section id="faq" className="relative scroll-mt-24 border-y border-[#ffffff0d] bg-[#080814]/55">
          <div className={shell}>
            <div className="max-w-2xl">
              <span className={sectionTag}>
                <Bot className="h-3.5 w-3.5 text-[#22d3ee]" aria-hidden="true" /> FAQ
              </span>
              <h2 className={h2Cls}>
                Questions, <span className="lp-gradient-text">answered plainly</span>
              </h2>
            </div>
            <div className="mt-10 grid gap-4 lg:grid-cols-2">
              {FAQS.map((item, i) => {
                const open = openFaq === i;
                return (
                  <div
                    key={item.q}
                    className={`self-start overflow-hidden rounded-3xl border transition ${
                      open
                        ? "border-[#a78bfa]/70 bg-[#ffffff0a] shadow-[0_24px_70px_-34px_rgba(139,92,246,0.9)]"
                        : "border-[#ffffff12] bg-[#ffffff05] hover:border-[#ffffff2e]"
                    }`}
                  >
                    <button
                      onClick={() => { setOpenFaq(open ? null : i); trackEvent("faq_open", { index: i }); }}
                      aria-expanded={open}
                      className={`flex w-full items-center justify-between gap-4 rounded px-6 py-5 text-left font-bold text-[#f6f3ff] ${focusRing}`}
                    >
                      <span>{item.q}</span>
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                          open ? "bg-[linear-gradient(135deg,#8b5cf6,#ff2d95)] text-[#ffffff]" : "bg-[#ffffff0a] text-[#c4b5fd]"
                        }`}
                        aria-hidden="true"
                      >
                        <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
                      </span>
                    </button>
                    {open && <p className="border-t border-[#ffffff0f] px-6 py-5 leading-relaxed text-[#b9b6d4]">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============================== CONTACT ============================== */}
        <section id="contact" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 lg:py-20">
          <div className="relative overflow-hidden rounded-[2.5rem] border border-[#ffffff1f] bg-[linear-gradient(130deg,#6d28d9,#ff2d95_55%,#ff8a3d)] px-6 py-16 text-center shadow-[0_40px_120px_-40px_rgba(255,45,149,0.85)] sm:px-12">
            <div className="lp-grid pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(620px_280px_at_50%_0%,rgba(255,255,255,0.28),transparent)]" aria-hidden="true" />
            <div className="relative">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl border border-[#ffffff40] bg-[#ffffff1f] text-[#ffffff]">
                <Sparkles className="h-7 w-7" aria-hidden="true" />
              </span>
              <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.03em] text-[#ffffff] sm:text-5xl">
                Let&apos;s make your brand iconic.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[17px] leading-relaxed text-[#ffffffd9]">
                Questions about plans, agency onboarding, or fitting OmniBrand around your channels? Email us — or tap the robot in the corner; it loves to help.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  onClick={() => mailTo("contact-section")}
                  className={`inline-flex items-center gap-2 rounded-full bg-[#ffffff] px-7 py-3.5 font-bold text-[#3b0a52] shadow-[0_16px_44px_-16px_rgba(0,0,0,0.55)] transition hover:-translate-y-0.5 hover:bg-[#f6f3ff] ${focusRing}`}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" /> {CONTACT_EMAIL} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  onClick={getStarted}
                  className={`inline-flex items-center gap-2 rounded-full border border-[#ffffff59] bg-[#ffffff1a] px-7 py-3.5 font-bold text-[#ffffff] transition hover:-translate-y-0.5 hover:bg-[#ffffff2b] ${focusRing}`}
                >
                  Or create a workspace <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-5 font-mono text-[11px] text-[#ffffffb3]">
                Agencies: mention how many client brands you manage. Replies during business hours.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* ============================== FOOTER ============================== */}
      <footer className="relative z-10 border-t border-[#ffffff0d] bg-[#04040b] text-[#a6a3c2]">
        <div className="h-1 bg-[linear-gradient(90deg,#8b5cf6,#ff2d95,#ffb84d,#22d3ee)]" aria-hidden="true" />
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <a href="#top" className={`inline-flex items-center gap-2.5 rounded-xl ${focusRing}`} aria-label="OmniBrand OS — back to top">
              <BrandMark className="h-10 w-10" />
              <span className="leading-none">
                <span className="block text-[17px] font-extrabold tracking-tight text-[#f6f3ff]">OmniBrand</span>
                <span className="mt-1 block font-mono text-[9px] font-bold uppercase tracking-[0.22em] text-[#c4b5fd]">Marketing OS</span>
              </span>
            </a>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#a6a3c2]">
              The unified AI-powered marketing &amp; customer-engagement platform. Create once. Publish everywhere. Engage intelligently. Measure everything.
            </p>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              onClick={() => mailTo("footer")}
              className={`mt-5 inline-flex items-center gap-2 rounded-full bg-[linear-gradient(100deg,#8b5cf6,#ff2d95_55%,#ff8a3d)] px-5 py-2.5 text-sm font-bold text-[#ffffff] shadow-[0_14px_40px_-14px_rgba(255,45,149,0.9)] transition hover:brightness-110 ${focusRing}`}
            >
              <Mail className="h-4 w-4" aria-hidden="true" /> {CONTACT_EMAIL}
            </a>
            <p className="mt-4 flex items-center gap-2 text-xs font-medium text-[#8b88a8]">
              <Globe className="h-3.5 w-3.5 text-[#c4b5fd]" aria-hidden="true" /> Next.js 14 · TypeScript · Supabase + Prisma · Docker
            </p>
          </div>
          <nav aria-label="Product">
            <h3 className="text-sm font-extrabold text-[#f6f3ff]">Product</h3>
            <ul className="mt-4 space-y-2.5 text-[15px] font-medium text-[#a6a3c2]">
              <li><a href="#features" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Features</a></li>
              <li><a href="#modules" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Modules</a></li>
              <li><a href="#how" className={`rounded hover:text-[#ffffff] ${focusRing}`}>How it works</a></li>
              <li><a href="#pricing" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Pricing</a></li>
              <li><a href="#faq" className={`rounded hover:text-[#ffffff] ${focusRing}`}>FAQ</a></li>
              <li><button onClick={demo} className={`rounded text-left hover:text-[#ffffff] ${focusRing}`}>Live demo / sign in</button></li>
            </ul>
          </nav>
          <nav aria-label="Company">
            <h3 className="text-sm font-extrabold text-[#f6f3ff]">Company</h3>
            <ul className="mt-4 space-y-2.5 text-[15px] font-medium text-[#a6a3c2]">
              <li><a href="#contact" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Contact us</a></li>
              <li><a href={`mailto:${CONTACT_EMAIL}`} onClick={() => mailTo("footer")} className={`rounded font-semibold text-[#c8ff3d] hover:text-[#ffffff] ${focusRing}`}>Email: {CONTACT_EMAIL}</a></li>
              <li><a href="#faq" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Help &amp; FAQ</a></li>
              <li><a href="/privacy-policy" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Privacy Policy</a></li>
              <li><a href="/terms" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Terms of Service</a></li>
              <li><a href="/data-deletion" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Data Deletion</a></li>
              <li><button onClick={getStarted} className={`rounded text-left hover:text-[#ffffff] ${focusRing}`}>Create a workspace</button></li>
              <li><a href="#top" className={`rounded hover:text-[#ffffff] ${focusRing}`}>Back to top ↑</a></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-[#ffffff0d] bg-[#030309]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs font-medium text-[#7c7996] sm:px-6">
            <p>© 2026 OmniBrand OS. All rights reserved.</p>
            <p className="font-mono text-[11px]">Vibrant landing v7 · Gen-Z 3D · pricing tiers proposed — confirm before billing</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
