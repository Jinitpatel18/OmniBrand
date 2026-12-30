"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useAppStore } from "@/store";
import { PanelLoader } from "@/components/ui/panel-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Compass,
  Search,
  BarChart,
  MapPin,
  KeyRound,
  Wrench,
  FileCode,
  Bot,
  AlertCircle,
  Lightbulb,
} from "lucide-react";
const SeoOverviewTab = dynamic(
  () => import("@/features/seo/components/SeoOverviewTab").then((m) => m.SeoOverviewTab),
  { ssr: false, loading: () => <PanelLoader /> }
);
const SearchConsoleTab = dynamic(
  () => import("@/features/seo/components/SearchConsoleTab").then((m) => m.SearchConsoleTab),
  { ssr: false, loading: () => <PanelLoader /> }
);
const Analytics4Tab = dynamic(
  () => import("@/features/seo/components/Analytics4Tab").then((m) => m.Analytics4Tab),
  { ssr: false, loading: () => <PanelLoader /> }
);
const BusinessProfileTab = dynamic(
  () =>
    import("@/features/seo/components/BusinessProfileTab").then((m) => m.BusinessProfileTab),
  { ssr: false, loading: () => <PanelLoader /> }
);
const KeywordsTab = dynamic(
  () => import("@/features/seo/components/KeywordsTab").then((m) => m.KeywordsTab),
  { ssr: false, loading: () => <PanelLoader /> }
);
const SiteAuditTab = dynamic(
  () => import("@/features/seo/components/SiteAuditTab").then((m) => m.SiteAuditTab),
  { ssr: false, loading: () => <PanelLoader /> }
);
const ContentOptimizationTab = dynamic(
  () =>
    import("@/features/seo/components/ContentOptimizationTab").then(
      (m) => m.ContentOptimizationTab
    ),
  { ssr: false, loading: () => <PanelLoader /> }
);
const GeoAeoTab = dynamic(
  () => import("@/features/seo/components/GeoAeoTab").then((m) => m.GeoAeoTab),
  { ssr: false, loading: () => <PanelLoader /> }
);

import { toast } from "react-hot-toast";

import type { LiveSiteAuditResult, LiveGeoAuditResult } from "@/lib/seo/live-auditor";

export default function SeoGeoPage() {
  const { brands, activeBrandId } = useAppStore();
  const activeBrand = brands.find((b) => b.id === activeBrandId) || brands[0];
  const [liveAudit, setLiveAudit] = useState<LiveSiteAuditResult | null>(null);
  const [liveGeo, setLiveGeo] = useState<LiveGeoAuditResult | null>(null);

  const [activeTab, setActiveTab] = useState<
    | "OVERVIEW"
    | "SEARCH_CONSOLE"
    | "ANALYTICS_4"
    | "BUSINESS_PROFILE"
    | "KEYWORDS"
    | "SITE_AUDIT"
    | "CONTENT_OPTIMISATION"
    | "GEO_AEO"
  >("OVERVIEW");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("google_seo_connected");
    const err = params.get("google_seo_error");
    if (connected) {
      setActiveTab("SEARCH_CONSOLE");
      toast.success("Google Search Console & GA4 connected!");
    } else if (err) {
      setActiveTab("SEARCH_CONSOLE");
      toast.error(`Google SEO connection failed: ${err}`, { duration: 8000 });
    }
    if (connected || err) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const tabs = [
    { id: "OVERVIEW", label: "Overview", icon: Compass },
    { id: "SEARCH_CONSOLE", label: "Search Console", icon: Search },
    { id: "ANALYTICS_4", label: "Analytics 4", icon: BarChart },
    { id: "BUSINESS_PROFILE", label: "Business Profile", icon: MapPin },
    { id: "KEYWORDS", label: "Keywords", icon: KeyRound, badge: "45 Tracked" },
    {
      id: "SITE_AUDIT",
      label: "Site Audit",
      icon: Wrench,
      badge: liveAudit ? `${liveAudit.issues.length} Issues` : "18 Issues",
    },
    { id: "CONTENT_OPTIMISATION", label: "Content Optimisation", icon: FileCode },
    {
      id: "GEO_AEO",
      label: "GEO / AEO",
      icon: Bot,
      badge: liveGeo ? `${liveGeo.readinessScore} Ready` : "82 Ready",
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <div className="h-6 w-6 flex items-center justify-center text-transparent bg-clip-text bg-gradient-to-tr from-[var(--brand-primary)] to-[var(--brand-secondary)]"><Compass /></div>
              <span>09 — Search Visibility & Generative Engine Intelligence</span>
            </h1>
            <Badge variant="brand" size="sm">{activeBrand?.name}</Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Organic crawl telemetry, SERP keyword tracking, technical crawler audit, local maps, and LLM answer engine readiness.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="brand"
            size="sm"
            onClick={() => setActiveTab("GEO_AEO")}
          >
            <Bot className="h-3.5 w-3.5 mr-1" />
            <span>Audit GEO Readiness</span>
          </Button>
        </div>
      </div>

      {/* Main Tab Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-white/10 scrollbar-none">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? "bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-secondary)] text-white shadow-xl shadow-[var(--brand-primary)]/40 dark:shadow-[var(--brand-secondary)]/40 font-bold scale-[1.02]"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/5 hover:scale-[1.02]"
              }`}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              <span>{tab.label}</span>
              {"badge" in tab && tab.badge && (
                <span
                  className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-white/10"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content Area */}
      <div className="pt-2">
        {activeTab === "OVERVIEW" && (
          <SeoOverviewTab
            activeBrandName={activeBrand?.name || "Apex"}
            liveAudit={liveAudit}
            liveGeo={liveGeo}
          />
        )}
        {activeTab === "SEARCH_CONSOLE" && <SearchConsoleTab />}
        {activeTab === "ANALYTICS_4" && <Analytics4Tab />}
        {activeTab === "BUSINESS_PROFILE" && <BusinessProfileTab />}
        {activeTab === "KEYWORDS" && <KeywordsTab />}
        {activeTab === "SITE_AUDIT" && (
          <SiteAuditTab liveAudit={liveAudit} onAuditComplete={setLiveAudit} />
        )}
        {activeTab === "CONTENT_OPTIMISATION" && <ContentOptimizationTab />}
        {activeTab === "GEO_AEO" && (
          <GeoAeoTab liveGeo={liveGeo} onGeoComplete={setLiveGeo} />
        )}
      </div>
    </div>
  );
}
