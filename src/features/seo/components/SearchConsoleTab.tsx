"use client";

import React, { useCallback, useEffect, useState } from "react";
import { GscQueryItem, GscPageItem } from "@/types/seo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "react-hot-toast";
import {
  Search,
  Eye,
  MousePointer,
  TrendingUp,
  ArrowUpDown,
  ExternalLink,
  Layers,
  ArrowUp,
  ArrowDown,
  Minus,
  Link2,
  RefreshCw,
  Unplug,
  Globe,
  ChevronDown,
  Check,
} from "lucide-react";

const SAMPLE_QUERIES: GscQueryItem[] = [
  { id: "q1", query: "whatsapp business api marketing automation", clicks: 4210, impressions: 38400, ctr: 10.96, position: 1.2, previousPosition: 2.1, movement: 1 },
  { id: "q2", query: "omnichannel marketing platform enterprise", clicks: 3680, impressions: 48900, ctr: 7.52, position: 2.8, previousPosition: 4.5, movement: 2 },
  { id: "q3", query: "rcs messaging for business", clicks: 2950, impressions: 32000, ctr: 9.21, position: 1.4, previousPosition: 1.4, movement: 0 },
  { id: "q4", query: "effort vs outcome marketing matrix", clicks: 2410, impressions: 18500, ctr: 13.02, position: 1.0, previousPosition: 1.0, movement: 0 },
  { id: "q5", query: "multi touch attribution model comparison", clicks: 2180, impressions: 42000, ctr: 5.19, position: 3.6, previousPosition: 5.2, movement: 2 },
];

const SAMPLE_PAGES: GscPageItem[] = [
  { id: "p1", url: "https://omnibrand.io/channels/whatsapp", clicks: 6840, impressions: 58000, ctr: 11.79, position: 1.4, indexStatus: "INDEXED" },
  { id: "p2", url: "https://omnibrand.io/platform/omnichannel", clicks: 5920, impressions: 72000, ctr: 8.22, position: 2.2, indexStatus: "INDEXED" },
  { id: "p3", url: "https://omnibrand.io/blog/effort-outcome-matrix", clicks: 4250, impressions: 31000, ctr: 13.71, position: 1.0, indexStatus: "INDEXED" },
  { id: "p4", url: "https://omnibrand.io/analytics/attribution", clicks: 3890, impressions: 64000, ctr: 6.07, position: 3.1, indexStatus: "INDEXED" },
];

export function SearchConsoleTab() {
  const [subTab, setSubTab] = useState<"QUERIES" | "PAGES">("QUERIES");
  const [metricFilter, setMetricFilter] = useState<"CLICKS" | "IMPRESSIONS" | "CTR" | "POSITION">("CLICKS");
  const [connected, setConnected] = useState(false);
  const [sites, setSites] = useState<Array<{ siteUrl: string; permissionLevel: string }>>([]);
  const [selectedSite, setSelectedSite] = useState<string>("");
  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [topQueries, setTopQueries] = useState<GscQueryItem[]>(SAMPLE_QUERIES);
  const [topPages, setTopPages] = useState<GscPageItem[]>(SAMPLE_PAGES);
  const [timeseries, setTimeseries] = useState<
    Array<{ date: string; clicks: number; impressions: number; ctr: number; position: number }>
  >([]);

  const fetchGscData = useCallback(async (siteOverride?: string) => {
    setIsLoading(true);
    setApiError(null);
    try {
      const qs = siteOverride ? `?siteUrl=${encodeURIComponent(siteOverride)}` : "";
      const res = await fetch(`/api/seo/gsc${qs}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setConnected(true);
        setApiError(data?.detail || data?.error || `Search Console API error (HTTP ${res.status})`);
        return;
      }
      if (data?.success && data.connected) {
        setConnected(true);
        setSites(data.sites || []);
        if (data.siteUrl) setSelectedSite(data.siteUrl);
        if (Array.isArray(data.topQueries)) setTopQueries(data.topQueries);
        if (Array.isArray(data.topPages)) setTopPages(data.topPages);
        if (Array.isArray(data.timeseries)) setTimeseries(data.timeseries);
      } else {
        setConnected(false);
        if (data?.diagnostic) {
          console.info("[GSC_STATUS]", data.diagnostic);
          if (data?.needsReconnect && !String(data.diagnostic).startsWith("No active GOOGLE_SEO")) {
            setApiError(data.diagnostic);
          }
        }
      }
    } catch (err: any) {
      setApiError(err?.message || "Failed to reach Search Console API");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGscData();
  }, [fetchGscData]);

  const handleDisconnect = async () => {
    await fetch("/api/seo/google/status", { method: "DELETE" });
    setConnected(false);
    setSites([]);
    setTimeseries([]);
    setTopQueries(SAMPLE_QUERIES);
    setTopPages(SAMPLE_PAGES);
    toast.success("Disconnected Google Search Console & GA4");
  };

  return (
    <div className="space-y-6">
      {/* Google Search Console OAuth Connection Bar */}
      <div className="relative z-30 p-4 rounded-2xl border border-blue-500/20 bg-slate-900/60 glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Search className="h-4 w-4 text-blue-400" />
          <span className="text-xs font-bold text-white">Google Search Console</span>
          <span
            className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
              connected
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-slate-700/50 text-slate-300 border border-white/10"
            }`}
          >
            {connected ? "LIVE GSC" : "SAMPLE BASELINE"}
          </span>
          {connected && sites.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setSiteMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/90 hover:border-blue-400/50 hover:bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              >
                <Globe className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                <span className="font-mono truncate max-w-[240px]">
                  {selectedSite || sites[0].siteUrl}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    siteMenuOpen ? "rotate-180 text-blue-400" : ""
                  }`}
                />
              </button>

              {siteMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setSiteMenuOpen(false)}
                  />
                  <div className="absolute left-0 mt-2 w-72 rounded-xl border border-white/15 bg-slate-950/95 backdrop-blur-xl shadow-2xl p-1.5 z-50 space-y-0.5 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      Verified Search Console Properties ({sites.length})
                    </div>
                    {sites.map((s) => {
                      const isActive = s.siteUrl === selectedSite;
                      return (
                        <button
                          key={s.siteUrl}
                          type="button"
                          onClick={() => {
                            setSelectedSite(s.siteUrl);
                            setSiteMenuOpen(false);
                            fetchGscData(s.siteUrl);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                            isActive
                              ? "bg-blue-500/15 text-blue-300 font-semibold"
                              : "text-slate-300 hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Globe className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                            <span className="font-mono truncate">{s.siteUrl}</span>
                          </div>
                          {isActive && <Check className="h-3.5 w-3.5 text-blue-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {connected ? (
            <>
              <Button size="sm" variant="outline" onClick={() => fetchGscData(selectedSite)} isLoading={isLoading}>
                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                <span>Sync GSC</span>
              </Button>
              <Button size="sm" variant="ghost" onClick={handleDisconnect} className="text-rose-400 hover:text-rose-300">
                <Unplug className="h-3.5 w-3.5 mr-1" />
                <span>Disconnect</span>
              </Button>
            </>
          ) : (
            <a
              href="/api/seo/google/connect"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2 transition-colors"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Connect Google Search Console &amp; GA4</span>
            </a>
          )}
        </div>
      </div>

      {/* 90-Day GSC Trend Visualizer */}
      {apiError && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300">
          ⚠ <strong>Google Search Console API Error:</strong> {apiError}
        </div>
      )}
      {connected && !apiError && sites.length === 0 && !isLoading && (
        <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-200">
          ℹ Google account connected, but <strong>0 verified Search Console properties</strong> were found for this Google account. Add &amp; verify your website in{" "}
          <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="underline font-bold">
            Google Search Console
          </a>{" "}
          and click <strong>Sync GSC</strong>.
        </div>
      )}
      <div className="p-5 rounded-2xl border border-white/10 glass-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Search className="h-5 w-5 text-blue-400" />
              <span>Google Search Console 90-Day Performance</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Verified first-party crawl telemetry, organic clicks, and average SERP rankings.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-white/10 text-xs font-mono">
            {(["CLICKS", "IMPRESSIONS", "CTR", "POSITION"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMetricFilter(m)}
                className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                  metricFilter === m
                    ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* 90-Day SVG Visual Area */}
        <div className="h-44 w-full flex items-end gap-1 pt-6 pb-2 px-2 border-b border-white/10">
          {(() => {
            const chartPoints =
              connected && timeseries.length > 0
                ? timeseries.slice(-45).map((pt) => {
                    const raw =
                      metricFilter === "CLICKS"
                        ? pt.clicks
                        : metricFilter === "IMPRESSIONS"
                        ? pt.impressions
                        : metricFilter === "CTR"
                        ? pt.ctr
                        : pt.position;
                    return { label: `${pt.date}: ${raw}`, raw };
                  })
                : Array.from({ length: 45 }).map((_, idx) => {
                    const progress = idx / 45;
                    let raw = Math.round(30 + progress * 55 + ((idx * 5) % 15));
                    if (metricFilter === "POSITION") {
                      raw = Math.round(80 - progress * 40 - ((idx * 3) % 10));
                    }
                    return { label: `${metricFilter}: ${raw}`, raw };
                  });
            const maxRaw = Math.max(1, ...chartPoints.map((p) => p.raw));

            return chartPoints.map((pt, idx) => {
              const heightPct = Math.max(8, Math.round((pt.raw / maxRaw) * 100));
              return (
                <div key={idx} className="flex-1 flex flex-col justify-end items-center h-full group relative">
                  <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-950 border border-white/20 p-1 rounded text-[10px] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-20 pointer-events-none">
                    {pt.label}
                  </div>
                  <div
                    className={`w-full rounded-t-sm transition-all duration-300 ${
                      metricFilter === "CLICKS"
                        ? "bg-blue-500/80 group-hover:bg-blue-400"
                        : metricFilter === "IMPRESSIONS"
                        ? "bg-indigo-500/80 group-hover:bg-indigo-400"
                        : metricFilter === "CTR"
                        ? "bg-emerald-500/80 group-hover:bg-emerald-400"
                        : "bg-amber-500/80 group-hover:bg-amber-400"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            });
          })()}
        </div>
        <div className="flex justify-between text-[10px] text-slate-500 font-mono px-2">
          <span>90 Days Ago</span>
          <span>45 Days Ago</span>
          <span>Today (Live Ingestion)</span>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="rounded-2xl border border-white/10 glass-card overflow-hidden p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSubTab("QUERIES")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                subTab === "QUERIES"
                  ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Top Queries (Search Terms)
            </button>
            <button
              onClick={() => setSubTab("PAGES")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                subTab === "PAGES"
                  ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Top Landing Pages (URLs)
            </button>
          </div>

          <span className="text-xs font-mono text-slate-400">
            {subTab === "QUERIES" ? `${topQueries.length} Top Organic Queries` : `${topPages.length} Top URLs`}
          </span>
        </div>

        {/* Queries Table */}
        {subTab === "QUERIES" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-slate-950/60 text-slate-400 text-[11px] font-mono">
                  <th className="py-2.5 px-3">QUERY</th>
                  <th className="py-2.5 px-3 text-right">CLICKS</th>
                  <th className="py-2.5 px-3 text-right">IMPRESSIONS</th>
                  <th className="py-2.5 px-3 text-right">CTR</th>
                  <th className="py-2.5 px-3 text-right">AVG POSITION</th>
                  <th className="py-2.5 px-3 text-right">MOVEMENT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {topQueries.map((q) => (
                  <tr key={q.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-3 font-semibold text-white">
                      {q.query}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-cyan-400 font-bold">
                      {q.clicks.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-400">
                      {q.impressions.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-emerald-400">
                      {q.ctr}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-white font-bold">
                      #{q.position.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {q.movement > 0 ? (
                        <span className="inline-flex items-center text-emerald-400 font-bold">
                          <ArrowUp className="h-3 w-3 mr-0.5" /> +{q.movement}
                        </span>
                      ) : q.movement < 0 ? (
                        <span className="inline-flex items-center text-rose-400 font-bold">
                          <ArrowDown className="h-3 w-3 mr-0.5" /> {q.movement}
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-slate-500">
                          <Minus className="h-3 w-3 mr-0.5" /> 0
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* Pages Table */
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-slate-950/60 text-slate-400 text-[11px] font-mono">
                  <th className="py-2.5 px-3">LANDING PAGE URL</th>
                  <th className="py-2.5 px-3 text-right">CLICKS</th>
                  <th className="py-2.5 px-3 text-right">IMPRESSIONS</th>
                  <th className="py-2.5 px-3 text-right">CTR</th>
                  <th className="py-2.5 px-3 text-right">AVG POSITION</th>
                  <th className="py-2.5 px-3 text-right">INDEX STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {topPages.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-3 font-mono text-slate-300">
                      <a href={p.url} target="_blank" rel="noreferrer" className="hover:text-cyan-400 flex items-center gap-1">
                        <span>{p.url}</span>
                        <ExternalLink className="h-3 w-3 text-slate-500" />
                      </a>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-cyan-400 font-bold">
                      {p.clicks.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-400">
                      {p.impressions.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-emerald-400">
                      {p.ctr}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-white font-bold">
                      #{p.position.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        {p.indexStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
