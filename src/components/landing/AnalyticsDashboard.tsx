"use client";

/**
 * "Project analytics" dashboard for the landing page.
 * All figures are real repository facts computed 2026-12-15
 * (see src/lib/landing/project-data.ts) — labelled as codebase
 * analytics, never dressed up as customer/revenue metrics.
 * Visitor funnel targets come from the handover report §5 and are
 * shown as targets, with the tracking hooks described in
 * docs/landing-analytics.md.
 */

import { useEffect, useMemo, useState } from "react";
import {
  AREA_BREAKDOWN,
  ATTRIBUTION_MODELS,
  CODEBASE_ANALYTICS,
  FUNNEL_TARGETS,
  trackEvent,
} from "@/lib/landing/project-data";

type Tab = "codebase" | "product" | "funnel";

const TABS: { id: Tab; label: string }[] = [
  { id: "codebase", label: "Codebase" },
  { id: "product", label: "Product surface" },
  { id: "funnel", label: "Funnel targets" },
];

function useInView<T extends HTMLElement>() {
  const [ref, setRef] = useState<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!ref) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setInView(true)),
      { threshold: 0.25 },
    );
    io.observe(ref);
    return () => io.disconnect();
  }, [ref]);
  return { ref: setRef, inView };
}

function SegmentedBar({ active }: { active: boolean }) {
  const total = AREA_BREAKDOWN.reduce((s, a) => s + a.lines, 0);
  return (
    <div>
      <div className="flex h-4 w-full overflow-hidden rounded-full" role="img"
        aria-label={AREA_BREAKDOWN.map((a) => `${a.label} ${a.lines.toLocaleString()} lines`).join(", ")}>
        {AREA_BREAKDOWN.map((a, i) => (
          <div
            key={a.label}
            className="h-full transition-all duration-700 ease-out"
            style={{
              width: active ? `${(a.lines / total) * 100}%` : "0%",
              background: a.color,
              transitionDelay: `${i * 90}ms`,
            }}
          />
        ))}
      </div>
      <ul className="mt-5 space-y-3">
        {AREA_BREAKDOWN.map((a) => (
          <li key={a.label} className="flex items-baseline justify-between gap-4 text-sm">
            <span className="flex items-center gap-2 text-slate-300">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: a.color }} />
              <span className="font-mono text-xs">{a.label}</span>
              <span className="hidden text-slate-500 sm:inline">{a.note}</span>
            </span>
            <span className="font-mono text-xs text-slate-400">
              {a.lines.toLocaleString()} lines · {a.files} files
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const KPI = [
  { label: "Files (excl. deps)", value: CODEBASE_ANALYTICS.totalFilesExclDeps.toLocaleString() },
  { label: "Lines — code · docs · SQL", value: CODEBASE_ANALYTICS.linesCodeDocsSql.toLocaleString() },
  { label: "App pages", value: String(CODEBASE_ANALYTICS.pages) },
  { label: "API routes", value: String(CODEBASE_ANALYTICS.apiRoutes) },
  { label: "Prisma models", value: String(CODEBASE_ANALYTICS.prismaModels) },
  { label: "Core completion (report)", value: `~${CODEBASE_ANALYTICS.completionPercent}%` },
];

export function AnalyticsDashboard() {
  const [tab, setTab] = useState<Tab>("codebase");
  const { ref, inView } = useInView<HTMLDivElement>();
  const max = useMemo(() => Math.max(...AREA_BREAKDOWN.map((a) => a.lines)), []);

  useEffect(() => {
    if (inView) trackEvent("analytics_tab_view", { tab });
  }, [inView, tab]);

  return (
    <div ref={ref} className="rounded-3xl border border-white/10 bg-[#0B1020]/90 p-5 shadow-2xl sm:p-8" id="analytics">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-blue-300">Computed from this repo · {CODEBASE_ANALYTICS.computedAt}</p>
          <h3 className="mt-1 text-xl font-extrabold text-white">Project analytics</h3>
        </div>
        <div className="flex rounded-full border border-white/10 bg-white/5 p-1" role="tablist" aria-label="Analytics views">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                tab === t.id ? "bg-[#3B82F6] text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {KPI.map((k) => (
          <div key={k.label} className="rounded-2xl border border-white/5 bg-white/[0.03] px-4 py-3">
            <dd className="font-mono text-xl font-bold text-white">{k.value}</dd>
            <dt className="mt-0.5 text-[11px] leading-tight text-slate-500">{k.label}</dt>
          </div>
        ))}
      </dl>

      <div className="mt-8 min-h-[260px]">
        {tab === "codebase" && (
          <div role="tabpanel">
            <SegmentedBar active={inView} />
            <div className="mt-8 space-y-2.5" aria-hidden="true">
              {AREA_BREAKDOWN.map((a, i) => (
                <div key={a.label} className="flex items-center gap-3">
                  <span className="w-24 text-right font-mono text-[11px] text-slate-500">{a.label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{ width: inView ? `${(a.lines / max) * 100}%` : "0%", background: a.color, transitionDelay: `${i * 90}ms` }}
                    />
                  </div>
                  <span className="w-16 font-mono text-[11px] text-slate-400">{a.lines.toLocaleString()}</span>
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs leading-relaxed text-slate-500">
              Counted excluding node_modules/.next. {CODEBASE_ANALYTICS.typescriptFiles} TypeScript +{" "}
              {CODEBASE_ANALYTICS.tsxFiles} TSX files. Quality gates at last verified build: {CODEBASE_ANALYTICS.buildStatus}.
            </p>
          </div>
        )}

        {tab === "product" && (
          <div role="tabpanel">
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h4 className="text-sm font-bold text-white">Data model — 11 Prisma models</h4>
                <p className="mt-2 font-mono text-xs leading-loose text-slate-400">
                  Organization · Workspace · Membership · Brand · BrandKit<br />
                  Campaign · Contact · Journey · SocialAccount · PublishJob · profiles
                </p>
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  Every model is workspace-scoped; the durable publish queue is the{" "}
                  <span className="font-mono text-slate-300">publish_jobs</span> table, polled by the worker — no in-memory-only state to lose on restart.
                </p>
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Revenue attribution — 4 models in-product</h4>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {ATTRIBUTION_MODELS.map((m) => (
                    <li key={m} className="rounded-full border border-rose-300/30 bg-rose-400/10 px-3 py-1 font-mono text-[11px] text-rose-200">{m}</li>
                  ))}
                </ul>
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  Analytics &amp; ROI ties campaigns to CRM contacts and attributed revenue. Six custom test suites cover adapters, policy gate, attribution, tenant isolation, idempotency and the composer end-to-end.
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === "funnel" && (
          <div role="tabpanel">
            <ul className="space-y-4">
              {FUNNEL_TARGETS.map((f) => (
                <li key={f.label}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-200">{f.label}</span>
                    <span className="font-mono text-xs text-slate-400">Target: {f.target}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/5">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#F43F5E] transition-all duration-700"
                      style={{ width: inView ? `${f.pct}%` : "0%" }} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{f.today}</p>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs leading-relaxed text-slate-500">
              Bars show the target range position, not measured traffic — this page fires{" "}
              <span className="font-mono text-slate-300">landing_view / hero_cta_click / chat_question</span> events
              (GA4/Plausible-ready) so real visitor→signup rates can replace targets once IDs are set in{" "}
              <span className="font-mono text-slate-300">.env</span>. See <span className="font-mono text-slate-300">docs/landing-analytics.md</span>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
