"use client";

import React, { useEffect, useState } from "react";
import { SeoSettingsForm } from "@/features/seo/components/SeoSettingsForm";
import {
  SEED_90_SEARCH_METRICS,
  SEED_12_COMPETITORS,
} from "@/lib/seed/seo-seed";
import { CompetitorBenchmarkItem } from "@/types/seo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Compass,
  TrendingUp,
  Search,
  Eye,
  MousePointer,
  MapPin,
  Bot,
  Users,
  BarChart3,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";

import type { LiveSiteAuditResult, LiveGeoAuditResult } from "@/lib/seo/live-auditor";

interface SeoOverviewTabProps {
  activeBrandName: string;
  liveAudit?: LiveSiteAuditResult | null;
  liveGeo?: LiveGeoAuditResult | null;
}

export function SeoOverviewTab({ activeBrandName, liveAudit, liveGeo }: SeoOverviewTabProps) {
  const [selectedCompetitor, setSelectedCompetitor] = useState<CompetitorBenchmarkItem | null>(null);
  const [showSeoForm, setShowSeoForm] = useState(false);
  const [seoSettings, setSeoSettings] = useState<any>(null);
  const [liveGsc, setLiveGsc] = useState<{
    connected: boolean;
    impressions: number;
    clicks: number;
    ctr: string;
    avgPos: string;
  } | null>(null);
  const [liveGa4, setLiveGa4] = useState<{
    connected: boolean;
    sessions: number;
    conversions: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/seo/gsc", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/seo/ga4", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([gsc, ga4]) => {
      if (!active) return;
      if (gsc?.success && gsc.connected && Array.isArray(gsc.timeseries)) {
        const rows = gsc.timeseries as Array<{ impressions: number; clicks: number; position: number }>;
        const impressions = rows.reduce((a, b) => a + (b.impressions || 0), 0);
        const clicks = rows.reduce((a, b) => a + (b.clicks || 0), 0);
        const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : "0.00";
        const avgPos =
          rows.length > 0
            ? (rows.reduce((a, b) => a + (b.position || 0), 0) / rows.length).toFixed(1)
            : "0.0";
        setLiveGsc({ connected: true, impressions, clicks, ctr, avgPos });
      }
      if (ga4?.success && ga4.connected && Array.isArray(ga4.channels)) {
        const sessions = ga4.channels.reduce((a: number, b: any) => a + (b.sessions || 0), 0);
        const conversions = ga4.channels.reduce((a: number, b: any) => a + (b.conversions || 0), 0);
        setLiveGa4({ connected: true, sessions, conversions });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSeoSave = (data: any) => {
    setSeoSettings(data);
    setShowSeoForm(false);
  };

  // Use live GSC metrics when connected, otherwise sample baseline
  const totalImpressions = liveGsc
    ? liveGsc.impressions
    : SEED_90_SEARCH_METRICS.reduce((acc, curr) => acc + curr.gscImpressions, 0);
  const totalClicks = liveGsc
    ? liveGsc.clicks
    : SEED_90_SEARCH_METRICS.reduce((acc, curr) => acc + curr.gscClicks, 0);
  const avgCtr = liveGsc
    ? liveGsc.ctr
    : totalImpressions > 0
    ? ((totalClicks / totalImpressions) * 100).toFixed(2)
    : "0.00";
  const avgPos = liveGsc
    ? liveGsc.avgPos
    : (
        SEED_90_SEARCH_METRICS.reduce((acc, curr) => acc + curr.gscAveragePosition, 0) /
        SEED_90_SEARCH_METRICS.length
      ).toFixed(1);

  const totalLocalInteractions = liveGa4
    ? liveGa4.conversions
    : SEED_90_SEARCH_METRICS.reduce(
        (acc, curr) => acc + curr.gbpCalls + curr.gbpDirections,
        0
      );

  return (
    <div className="space-y-6">
      {/* Live Data vs Baseline Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
              liveGsc || liveGa4 || liveAudit || liveGeo
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-slate-700/50 text-slate-300 border border-white/10"
            }`}
          >
            {liveGsc || liveGa4 || liveAudit || liveGeo ? "LIVE TELEMETRY ACTIVE" : "SAMPLE BASELINE"}
          </span>
          <span className="text-slate-400">
            {liveGsc ? "GSC Connected" : "GSC Sample"} • {liveGa4 ? "GA4 Connected" : "GA4 Sample"}
            {liveAudit ? ` • Site Health ${liveAudit.healthScore}/100` : ""}
          </span>
        </div>
      </div>

      {/* Search & GEO Scorecards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-400 uppercase">Organic Impressions</span>
            <Eye className="h-3.5 w-3.5 text-blue-400" />
          </div>
          <div className="text-xl font-bold text-white font-mono mt-1">
            {totalImpressions >= 1000000
              ? `${(totalImpressions / 1000000).toFixed(2)}M`
              : totalImpressions.toLocaleString()}
          </div>
          <span className="text-[10px] text-emerald-400 font-mono">
            {liveGsc ? "Live GSC 90d" : "+18.4% 90d trend"}
          </span>
        </div>

        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-400 uppercase">Organic Clicks</span>
            <MousePointer className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <div className="text-xl font-bold text-cyan-400 font-mono mt-1">
            {totalClicks >= 10000
              ? `${(totalClicks / 1000).toFixed(1)}K`
              : totalClicks.toLocaleString()}
          </div>
          <span className="text-[10px] text-emerald-400 font-mono">
            {liveGsc ? "Live GSC 90d" : "+24.2% 90d trend"}
          </span>
        </div>

        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-400 uppercase">Average CTR</span>
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400 font-mono mt-1">
            {avgCtr}%
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            {liveGsc ? "Live GSC average" : "+0.4% SERP snippet"}
          </span>
        </div>

        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-400 uppercase">Average Position</span>
            <Search className="h-3.5 w-3.5 text-indigo-400" />
          </div>
          <div className="text-xl font-bold text-white font-mono mt-1">
            #{avgPos}
          </div>
          <span className="text-[10px] text-emerald-400 font-mono">
            {liveGsc ? "Live SERP avg" : "▲ 3.2 positions"}
          </span>
        </div>

        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-400 uppercase">
              {liveGa4 ? "GA4 Conversions" : "Local Actions"}
            </span>
            <MapPin className="h-3.5 w-3.5 text-pink-400" />
          </div>
          <div className="text-xl font-bold text-pink-400 font-mono mt-1">
            {totalLocalInteractions.toLocaleString()}
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            {liveGa4 ? `${liveGa4.sessions.toLocaleString()} GA4 sessions` : "Calls & Directions"}
          </span>
        </div>

        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-emerald-300 uppercase">GEO Readiness</span>
            <Bot className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400 font-mono mt-1">
            {liveGeo ? `${liveGeo.readinessScore} / 100` : "82 / 100"}
          </div>
          <span className="text-[10px] text-emerald-300 font-mono">
            {liveGeo
              ? `Live Scan • Site Health ${liveAudit ? `${liveAudit.healthScore}/100` : "Ready"}`
              : liveAudit
              ? `Live Site Health: ${liveAudit.healthScore}/100`
              : "Perplexity & ChatGPT Ready"}
          </span>
        </div>
      </div>

      {/* Competitor Benchmarking Panel (12 Competitors) */}
      <div className="p-5 rounded-2xl border border-white/10 glass-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[var(--brand-primary)]" />
              <h3 className="text-base font-bold text-white">
                Competitor Share-of-Voice & Content Velocity (12 Tracked Entities)
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Comparative landscape tracking organic keyword overlap, publishing cadence, and format dominance.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Target Brand: <strong className="text-white">{activeBrandName}</strong> (Share of Voice: 18.2%)
          </span>
        </div>

        {/* 12 Competitors Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-slate-950/60 text-slate-400 text-[11px] font-mono">
                <th className="py-2.5 px-3">COMPETITOR</th>
                <th className="py-2.5 px-3">DOMAIN</th>
                <th className="py-2.5 px-3">SHARE OF VOICE</th>
                <th className="py-2.5 px-3 text-right">POSTS / MO</th>
                <th className="py-2.5 px-3">TOP FORMATS</th>
                <th className="py-2.5 px-3 text-right">KEYWORD OVERLAP</th>
                <th className="py-2.5 px-3 text-right">ENG. RATE</th>
                <th className="py-2.5 px-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {SEED_12_COMPETITORS.map((comp) => (
                <tr key={comp.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-3 font-semibold text-white">
                    {comp.name}
                  </td>
                  <td className="py-3 px-3 text-slate-400 font-mono text-[11px]">
                    {comp.domain}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <div className="w-20 bg-[#ece8fb] dark:bg-[#ffffff14] h-2 rounded-full overflow-hidden border border-[#8b5cf6]/20">
                        <div
                          className="bg-[var(--brand-primary)] h-full rounded-full"
                          style={{ width: `${comp.shareOfVoice * 3.5}%` }}
                        />
                      </div>
                      <span className="font-mono text-slate-200 font-bold text-[11px]">
                        {comp.shareOfVoice}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-300">
                    {comp.postFrequencyMonthly}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex flex-wrap gap-1">
                      {comp.topFormats.map((f, fIdx) => (
                        <span
                          key={fIdx}
                          className="px-1.5 py-0.5 rounded text-[10px] bg-[#ede9fe] text-[#5b21b6] border border-[#8b5cf6]/20 dark:bg-[#ffffff0f] dark:text-[#d9d6ef] dark:border-[#ffffff14]"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-amber-400 font-semibold">
                    {comp.overlapKeywordsCount} kws
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-cyan-400">
                    {comp.avgEngagementRate}%
                  </td>
                  <td className="py-3 px-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-[11px] h-7 px-2"
                      onClick={() => setSelectedCompetitor(comp)}
                    >
                      <span>SWOT</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Competitor SWOT Detail Modal */}
      {selectedCompetitor && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/15 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  {selectedCompetitor.name} ({selectedCompetitor.domain})
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  Share of Voice: {selectedCompetitor.shareOfVoice}% • Overlap: {selectedCompetitor.overlapKeywordsCount} keywords
                </span>
              </div>
              <Badge variant="brand" size="sm">Competitor Profile</Badge>
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-200">
                <strong className="text-emerald-400 font-semibold block mb-0.5">Known Strengths:</strong>
                {selectedCompetitor.strengths}
              </div>
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-200">
                <strong className="text-rose-400 font-semibold block mb-0.5">Exploitable Weaknesses & Gaps:</strong>
                {selectedCompetitor.weaknesses}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button size="sm" variant="outline" onClick={() => setSelectedCompetitor(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* SEO Settings Button & Form */}
      <div className="pt-4 border-t border-white/10">
        <Button onClick={() => setShowSeoForm(!showSeoForm)}>
          {showSeoForm ? "Hide SEO Settings Form" : "Edit Brand SEO Settings"}
        </Button>
        {showSeoForm && (
          <div className="mt-4 p-4 rounded-xl border border-white/10 glass-card">
            <SeoSettingsForm
              brandId="brand-1" // Replace with actual dynamic brandId
              initialData={seoSettings}
              onSave={handleSeoSave}
            />
          </div>
        )}
      </div>
    </div>
  );
}
