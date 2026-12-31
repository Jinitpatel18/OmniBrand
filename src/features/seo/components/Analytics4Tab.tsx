"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Ga4ChannelItem, Ga4LandingPageItem } from "@/types/seo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "react-hot-toast";
import {
  BarChart,
  Users,
  Clock,
  TrendingUp,
  ExternalLink,
  Target,
  ArrowUpDown,
  Link2,
  RefreshCw,
  Unplug,
  Layers,
  ChevronDown,
  Check,
} from "lucide-react";

const SAMPLE_CHANNELS: Ga4ChannelItem[] = [
  { id: "c1", channelGroup: "Organic Search", sessions: 54200, engagementRate: 64.2, conversions: 2180, revenue: 142000, bounceRate: 35.8 },
  { id: "c2", channelGroup: "Paid Search (Google Ads)", sessions: 38400, engagementRate: 58.5, conversions: 1840, revenue: 118400, bounceRate: 41.5 },
  { id: "c3", channelGroup: "Direct Traffic", sessions: 28900, engagementRate: 72.1, conversions: 1420, revenue: 84500, bounceRate: 27.9 },
  { id: "c4", channelGroup: "Organic Social", sessions: 24500, engagementRate: 51.4, conversions: 890, revenue: 46200, bounceRate: 48.6 },
];

const SAMPLE_PAGES: Ga4LandingPageItem[] = [
  { id: "lp1", path: "/platform/omnichannel", title: "Omnichannel Marketing Platform", sessions: 32400, avgEngagementTime: "2m 48s", bounceRate: 32.4, conversions: 1420 },
  { id: "lp2", path: "/channels/whatsapp", title: "WhatsApp Business API Marketing", sessions: 28500, avgEngagementTime: "3m 15s", bounceRate: 28.1, conversions: 1680 },
  { id: "lp3", path: "/pricing", title: "Transparent SaaS Pricing & Plans", sessions: 22100, avgEngagementTime: "1m 55s", bounceRate: 34.0, conversions: 1140 },
];

export function Analytics4Tab() {
  const [connected, setConnected] = useState(false);
  const [properties, setProperties] = useState<Array<{ propertyId: string; displayName: string }>>([]);
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [propMenuOpen, setPropMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [channelData, setChannelData] = useState<Ga4ChannelItem[]>(SAMPLE_CHANNELS);
  const [landingPages, setLandingPages] = useState<Ga4LandingPageItem[]>(SAMPLE_PAGES);

  const fetchGa4Data = useCallback(async (propOverride?: string) => {
    setIsLoading(true);
    setApiError(null);
    try {
      const qs = propOverride ? `?propertyId=${encodeURIComponent(propOverride)}` : "";
      const res = await fetch(`/api/seo/ga4${qs}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setConnected(true);
        setApiError(data?.detail || data?.error || `GA4 API error (HTTP ${res.status})`);
        return;
      }
      if (data?.success && data.connected) {
        setConnected(true);
        setProperties(data.properties || []);
        if (data.propertyId) setSelectedProperty(data.propertyId);
        if (Array.isArray(data.channels) && data.channels.length > 0) setChannelData(data.channels);
        if (Array.isArray(data.landingPages) && data.landingPages.length > 0) setLandingPages(data.landingPages);
      } else {
        setConnected(false);
        if (data?.diagnostic) {
          console.info("[GA4_STATUS]", data.diagnostic);
          if (data?.needsReconnect && !String(data.diagnostic).startsWith("No active GOOGLE_SEO")) {
            setApiError(data.diagnostic);
          }
        }
      }
    } catch (err: any) {
      setApiError(err?.message || "Failed to reach GA4 API");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGa4Data();
  }, [fetchGa4Data]);

  const handleDisconnect = async () => {
    await fetch("/api/seo/google/status", { method: "DELETE" });
    setConnected(false);
    setProperties([]);
    setChannelData(SAMPLE_CHANNELS);
    setLandingPages(SAMPLE_PAGES);
    toast.success("Disconnected Google Analytics 4 & Search Console");
  };

  const totalSessions = channelData.reduce((acc, curr) => acc + curr.sessions, 0);
  const totalConversions = channelData.reduce((acc, curr) => acc + curr.conversions, 0);
  const avgBounce =
    channelData.length > 0
      ? (channelData.reduce((acc, curr) => acc + curr.bounceRate, 0) / channelData.length).toFixed(1)
      : "0.0";

  return (
    <div className="space-y-6">
      {/* GA4 OAuth Connection Bar */}
      <div className="relative z-30 p-4 rounded-2xl border border-indigo-500/20 bg-slate-900/60 glass-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <BarChart className="h-4 w-4 text-indigo-400" />
          <span className="text-xs font-bold text-white">Google Analytics 4 (GA4)</span>
          <span
            className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
              connected
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-slate-700/50 text-slate-300 border border-white/10"
            }`}
          >
            {connected ? "LIVE GA4" : "SAMPLE BASELINE"}
          </span>
          {connected && properties.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setPropMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/90 hover:border-indigo-400/50 hover:bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              >
                <Layers className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                <span className="truncate max-w-[240px]">
                  {properties.find((p) => p.propertyId === selectedProperty)?.displayName ||
                    properties[0].displayName}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    propMenuOpen ? "rotate-180 text-indigo-400" : ""
                  }`}
                />
              </button>

              {propMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setPropMenuOpen(false)}
                  />
                  <div className="absolute left-0 mt-2 w-72 rounded-xl border border-white/15 bg-slate-950/95 backdrop-blur-xl shadow-2xl p-1.5 z-50 space-y-0.5 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      GA4 Properties ({properties.length})
                    </div>
                    {properties.map((p) => {
                      const isActive = p.propertyId === selectedProperty;
                      return (
                        <button
                          key={p.propertyId}
                          type="button"
                          onClick={() => {
                            setSelectedProperty(p.propertyId);
                            setPropMenuOpen(false);
                            fetchGa4Data(p.propertyId);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                            isActive
                              ? "bg-indigo-500/15 text-indigo-300 font-semibold"
                              : "text-slate-300 hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Layers className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                            <span className="truncate">{p.displayName}</span>
                          </div>
                          {isActive && <Check className="h-3.5 w-3.5 text-indigo-400 shrink-0" />}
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
              <Button size="sm" variant="outline" onClick={() => fetchGa4Data(selectedProperty)} isLoading={isLoading}>
                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                <span>Sync GA4</span>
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
              <span>Connect Google Analytics 4</span>
            </a>
          )}
        </div>
      </div>

      {/* GA4 Macro Metrics */}
      {apiError && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300">
          ⚠ <strong>Google Analytics 4 API Error:</strong> {apiError}
        </div>
      )}
      {connected && !apiError && properties.length === 0 && !isLoading && (
        <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-200">
          ℹ Google account connected, but <strong>0 GA4 properties</strong> were found for this Google account. Ensure your GA4 property is linked to this Google email and click <strong>Sync GA4</strong>.
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase">GA4 Total Sessions</span>
          <div className="text-2xl font-bold text-white font-mono mt-1">
            {totalSessions.toLocaleString()}
          </div>
          <span className="text-[10px] text-emerald-400 font-mono">+16.8% vs prior 90d</span>
        </div>

        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase">GA4 Key Conversions</span>
          <div className="text-2xl font-bold text-emerald-400 font-mono mt-1">
            {totalConversions.toLocaleString()}
          </div>
          <span className="text-[10px] text-emerald-400 font-mono">4.51% blended conversion rate</span>
        </div>

        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase">Avg Engagement Time</span>
          <div className="text-2xl font-bold text-cyan-400 font-mono mt-1">
            2m 54s
          </div>
          <span className="text-[10px] text-slate-400 font-mono">+28s session depth</span>
        </div>

        <div className="p-4 rounded-xl border border-white/10 glass-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase">GA4 Bounce Rate</span>
          <div className="text-2xl font-bold text-indigo-400 font-mono mt-1">
            {avgBounce}%
          </div>
          <span className="text-[10px] text-emerald-400 font-mono">
            {connected ? "Live 90-day average" : "-4.1% improvement"}
          </span>
        </div>
      </div>

      {/* Channel Grouping Performance Table */}
      <div className="p-5 rounded-2xl border border-white/10 glass-card space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart className="h-4 w-4 text-[var(--brand-primary)]" />
              <span>GA4 Default Channel Grouping Acquisition Breakdown</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Traffic acquisition volume, on-site engagement rate, and attributed web conversions.
            </p>
          </div>
          <Badge variant="brand" size="sm">GA4 Stream Active</Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-slate-950/60 text-slate-400 text-[11px] font-mono">
                <th className="py-2.5 px-3">CHANNEL GROUP</th>
                <th className="py-2.5 px-3 text-right">SESSIONS</th>
                <th className="py-2.5 px-3 text-right">ENGAGEMENT RATE</th>
                <th className="py-2.5 px-3 text-right">BOUNCE RATE</th>
                <th className="py-2.5 px-3 text-right">CONVERSIONS</th>
                <th className="py-2.5 px-3 text-right">ATTRIBUTED VALUE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {channelData.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-3 font-semibold text-white">
                    {c.channelGroup}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-300">
                    {c.sessions.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-cyan-400 font-bold">
                    {c.engagementRate}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-400">
                    {c.bounceRate}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-400 font-bold">
                    {c.conversions.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-400 font-bold">
                    ${c.revenue.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Landing Page Performance Table */}
      <div className="p-5 rounded-2xl border border-white/10 glass-card space-y-4">
        <h3 className="text-sm font-bold text-white">
          Landing Page Behavioral Performance
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-slate-950/60 text-slate-400 text-[11px] font-mono">
                <th className="py-2.5 px-3">PAGE PATH & TITLE</th>
                <th className="py-2.5 px-3 text-right">SESSIONS</th>
                <th className="py-2.5 px-3 text-right">AVG TIME</th>
                <th className="py-2.5 px-3 text-right">BOUNCE RATE</th>
                <th className="py-2.5 px-3 text-right">CONVERSIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {landingPages.map((lp) => (
                <tr key={lp.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-3">
                    <div className="font-semibold text-white">{lp.title}</div>
                    <div className="font-mono text-slate-400 text-[10px]">{lp.path}</div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-300">
                    {lp.sessions.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-cyan-400 font-bold">
                    {lp.avgEngagementTime}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-400">
                    {lp.bounceRate}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-400 font-bold">
                    {lp.conversions.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
