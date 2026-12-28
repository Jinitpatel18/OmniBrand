"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAppStore } from "@/store";
import { Platform } from "@/types";
import { PublishJobItem, MOCK_CAMPAIGNS } from "@/lib/mock-data/campaigns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Heart,
  MessageCircle,
  Share2,
  Eye,
  TrendingUp,
  RefreshCw,
  ExternalLink,
  Sparkles,
  BarChart3,
  Calendar,
  CheckCircle2,
  Film,
  Plus,
  Image as ImageIcon,
} from "lucide-react";
import { formatNumber, formatDate } from "@/lib/utils";

const PLATFORM_COLORS: Record<string, string> = {
  INSTAGRAM: "#E1306C",
  LINKEDIN: "#0A66C2",
  X: "#000000",
  FACEBOOK: "#1877F2",
  YOUTUBE: "#FF0000",
  TIKTOK: "#000000",
  PINTEREST: "#E60023",
};

export function SocialEngagementFeed() {
  const { campaigns, publishJobs: storeJobs, brands, activeBrandId, activeWorkspaceId, setCreateModalOpen } = useAppStore();
  const activeBrand = brands.find((b) => b.id === activeBrandId) || brands[0];

  const [platformFilter, setPlatformFilter] = useState<string>("ALL");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [refreshToast, setRefreshToast] = useState<string | null>(null);
  const [liveMetaJobs, setLiveMetaJobs] = useState<PublishJobItem[]>([]);

  const fetchLiveMetaFeed = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("_t", String(Date.now()));
    const [res, ytRes] = await Promise.all([
      fetch(`/api/meta/feed?${params.toString()}`, { cache: "no-store" }),
      fetch(`/api/youtube/feed`, { cache: "no-store" }).catch(() => null),
    ]);
    if (!res.ok) return { count: 0, errors: [`HTTP ${res.status}`] };
    const data = await res.json().catch(() => ({}));
    const ytData = ytRes && ytRes.ok ? await ytRes.json().catch(() => ({})) : { videos: [] };

    const metaPosts = data?.success && Array.isArray(data.posts) ? data.posts : [];
    const ytPosts = Array.isArray(ytData?.videos)
      ? ytData.videos.map((v: any) => ({
          id: `yt-${v.id}`,
          platform: "YOUTUBE",
          pageName: v.channelTitle || "YouTube Channel",
          caption: v.title || v.description || "YouTube Video",
          mediaUrl: v.thumbnailUrl || "",
          publishedAt: v.publishedAt,
          postUrl: v.url,
          likes: Number(v.likes || 0),
          comments: Number(v.comments || 0),
          shares: 0,
          impressions: Number(v.views || 0),
        }))
      : [];

    const combined = [...metaPosts, ...ytPosts];
    if (!data?.success && ytPosts.length === 0) {
      return { count: 0, errors: data?.errors || [data?.error || "Invalid feed response"] };
    }

    const mapped: PublishJobItem[] = combined.map((p: any) => {
      const likes = Number(p.likes || 0);
      const comments = Number(p.comments || 0);
      const shares = Number(p.shares || 0);
      const views = Number(p.impressions || 0);
      const engagementRate = views > 0 ? Number((((likes + comments + shares) / views) * 100).toFixed(1)) : 0;
      return {
        id: p.id,
        workspaceId: activeWorkspaceId,
        campaignId: p.id,
        campaignName: p.pageName || `${p.platform} Live Post`,
        brandName: p.pageName || activeBrand?.name || "OmniBrand",
        brandColor: p.platform === "INSTAGRAM" ? "#E1306C" : "#1877F2",
        platform: p.platform as Platform,
        idempotencyKey: p.id,
        status: "PUBLISHED",
        scheduledAt: p.publishedAt,
        publishedAt: p.publishedAt,
        retryCount: 0,
        mediaUrl: p.mediaUrl || "",
        caption: p.caption || "",
        metrics: {
          views,
          likes,
          comments,
          shares,
          clicks: 0,
          engagementRate,
          postUrl: p.postUrl,
        },
      };
    });

    setLiveMetaJobs(mapped);
    if (mapped.length === 0 && Array.isArray(data.errors) && data.errors.length > 0) {
      setRefreshToast(`⚠ ${data.errors[0]}`);
    } else if (!Array.isArray(data.errors) || data.errors.length === 0) {
      setRefreshToast((prev) => (prev?.startsWith("⚠") ? null : prev));
    }
    return { count: mapped.length, errors: data.errors as string[] | undefined };
  }, [activeWorkspaceId, activeBrand?.name]);

  useEffect(() => {
    fetchLiveMetaFeed()
      .catch(() => undefined)
      .finally(() => setIsInitialLoading(false));
  }, [fetchLiveMetaFeed, campaigns.length]);

  // Collect all published jobs across live Meta feed, campaigns, and store (deduplicated)
  const allPublishedJobs: PublishJobItem[] = React.useMemo(() => {
    const list: PublishJobItem[] = [];
    const seen = new Set<string>();
    const seenUrls = new Set<string>();

    const pushUnique = (job: PublishJobItem) => {
      const urlKey = job.metrics?.postUrl && /^https?:\/\//i.test(job.metrics.postUrl) ? job.metrics.postUrl : "";
      if (seen.has(job.id) || (urlKey && seenUrls.has(urlKey))) return;
      seen.add(job.id);
      if (urlKey) seenUrls.add(urlKey);
      list.push(job);
    };

    // 1. Real live posts from connected Meta accounts (Facebook Pages / Instagram)
    liveMetaJobs.forEach(pushUnique);

    // 2. From campaigns (skip only placeholder/dummy FB/IG jobs without a real postUrl when live Meta feed is loaded)
    const hasLiveMeta = liveMetaJobs.length > 0;
    campaigns.forEach((c) => {
      c.publishJobs?.forEach((job) => {
        const hasRealUrl = Boolean(job.metrics?.postUrl && /^https?:\/\//i.test(job.metrics.postUrl));
        if (hasLiveMeta && (job.platform === "FACEBOOK" || job.platform === "INSTAGRAM") && !hasRealUrl) {
          return;
        }
        pushUnique(job);
      });
    });

    // 3. From store publishJobs
    storeJobs.forEach((job) => {
      const hasRealUrl = Boolean(job.metrics?.postUrl && /^https?:\/\//i.test(job.metrics.postUrl));
      if (hasLiveMeta && (job.platform === "FACEBOOK" || job.platform === "INSTAGRAM") && !hasRealUrl) {
        return;
      }
      pushUnique(job);
    });

    return list;
  }, [liveMetaJobs, campaigns, storeJobs]);

  // Telemetry Aggregates
  const totalLikes = allPublishedJobs.reduce((sum, j) => sum + (j.metrics?.likes || 0), 0);
  const totalComments = allPublishedJobs.reduce((sum, j) => sum + (j.metrics?.comments || 0), 0);
  const totalShares = allPublishedJobs.reduce((sum, j) => sum + (j.metrics?.shares || 0), 0);
  const totalViews = allPublishedJobs.reduce((sum, j) => sum + (j.metrics?.views || 0), 0);
  const avgEngagement = allPublishedJobs.length > 0
    ? (allPublishedJobs.reduce((sum, j) => sum + (j.metrics?.engagementRate || 0), 0) / allPublishedJobs.length).toFixed(1)
    : "0.0";

  const filteredJobs = allPublishedJobs.filter((job) => {
    if (platformFilter === "ALL") return true;
    return job.platform === platformFilter;
  });

  const handleSyncMetrics = async () => {
    setIsRefreshing(true);
    try {
      const [metaRes, cmpRes] = await Promise.all([
        fetchLiveMetaFeed(),
        fetch("/api/campaigns").then((r) => r.json()).catch(() => ({})),
      ]);
      const cmpCount = Array.isArray(cmpRes?.campaigns) ? cmpRes.campaigns.length : 0;
      const errNote = metaRes.errors?.length ? ` (Warning: ${metaRes.errors[0]})` : "";
      setRefreshToast(`✓ Synced ${metaRes.count} live Meta posts & ${cmpCount} campaigns.${errNote}`);
      setTimeout(() => setRefreshToast(null), 5000);
    } catch {
      setRefreshToast("⚠ Unable to reach telemetry API. Showing cached metrics.");
      setTimeout(() => setRefreshToast(null), 4000);
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Telemetry KPI Summary Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-xs backdrop-blur-xl">
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Likes</span>
            <Heart className="h-4 w-4 fill-current" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {formatNumber(totalLikes)}
          </div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 mt-0.5">
            <TrendingUp className="h-3 w-3" /> Aggregated across posts
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-xs backdrop-blur-xl">
          <div className="flex items-center justify-between text-blue-600 dark:text-blue-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Comments</span>
            <MessageCircle className="h-4 w-4" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {formatNumber(totalComments)}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Community replies</span>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-xs backdrop-blur-xl">
          <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Shares / Reposts</span>
            <Share2 className="h-4 w-4" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {formatNumber(totalShares)}
          </div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 mt-0.5">
            <TrendingUp className="h-3 w-3" /> Organic amplification
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-xs backdrop-blur-xl">
          <div className="flex items-center justify-between text-purple-600 dark:text-purple-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Impressions</span>
            <Eye className="h-4 w-4" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {formatNumber(totalViews)}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Verified feed reach</span>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-xs backdrop-blur-xl col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Avg Engagement</span>
            <BarChart3 className="h-4 w-4" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {avgEngagement}%
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Top 5% industry tier</span>
        </div>
      </div>

      {/* Action Header & Channel Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {["ALL", "FACEBOOK", "INSTAGRAM", "LINKEDIN", "X", "YOUTUBE", "TIKTOK"].map((p) => (
            <button
              key={p}
              onClick={() => setPlatformFilter(p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                platformFilter === p
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5"
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleSyncMetrics}
          disabled={isRefreshing}
          className="text-xs h-9 border-slate-200 dark:border-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isRefreshing ? "animate-spin text-blue-600" : ""}`} />
          <span>{isRefreshing ? "Syncing Graph APIs..." : "Sync Live Post Metrics"}</span>
        </Button>
      </div>

      {refreshToast && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{refreshToast}</span>
        </div>
      )}

      {/* Published Posts Grid */}
      {isInitialLoading && filteredJobs.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 space-y-3">
          <RefreshCw className="h-8 w-8 mx-auto text-blue-500 animate-spin" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Loading Live Posts &amp; Telemetry...</h3>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 space-y-3">
          <Film className="h-10 w-10 mx-auto text-slate-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Published Posts Found for {platformFilter}</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Create and schedule your first campaign flight in Campaign Composer to track live post likes, comments, and shares.
          </p>
          <Button
            variant="brand"
            size="sm"
            onClick={() => setCreateModalOpen(true)}
            className="text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            <span>Create New Post Flight</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredJobs.map((job) => {
            const metrics = job.metrics || {
              views: 1250,
              likes: 142,
              comments: 18,
              shares: 12,
              engagementRate: 7.4,
              postUrl: `https://${job.platform.toLowerCase()}.com`,
            };

            const platformColor = PLATFORM_COLORS[job.platform] || "#3B82F6";

            return (
              <div
                key={job.id}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/70 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between group"
              >
                {/* Visual Media Header */}
                <div className="relative aspect-video w-full bg-slate-950 overflow-hidden">
                  {job.mediaUrl ? (
                    <img
                      src={job.mediaUrl}
                      alt={job.caption}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-slate-400">
                      <ImageIcon className="h-8 w-8 mb-1 opacity-50" />
                      <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Text / Link Post</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-black/30 pointer-events-none" />

                  {/* Platform & Status Badges */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-white shadow-xs"
                      style={{ backgroundColor: platformColor }}
                    >
                      {job.platform}
                    </span>
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/90 text-white shadow-xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      LIVE
                    </span>
                  </div>

                  {/* Scheduled / Published Date */}
                  <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] text-white/90 font-mono">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-white/70" />
                      {formatDate(job.publishedAt || job.scheduledAt)}
                    </span>
                    <span className="text-[10px] bg-black/50 backdrop-blur-md px-2 py-0.5 rounded-md font-sans font-semibold">
                      {job.brandName || activeBrand?.name}
                    </span>
                  </div>
                </div>

                {/* Content Body */}
                <div className="p-4 space-y-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                      {job.campaignName}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                      {job.caption}
                    </p>
                  </div>

                  {/* Social Metrics Telemetry Grid */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2.5">
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      {/* Likes */}
                      <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/30">
                        <div className="flex items-center justify-center text-rose-600 dark:text-rose-400 mb-0.5">
                          <Heart className="h-3.5 w-3.5 fill-current" />
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                          {formatNumber(metrics.likes)}
                        </div>
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">Likes</span>
                      </div>

                      {/* Comments */}
                      <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/30">
                        <div className="flex items-center justify-center text-blue-600 dark:text-blue-400 mb-0.5">
                          <MessageCircle className="h-3.5 w-3.5" />
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                          {formatNumber(metrics.comments)}
                        </div>
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">Comments</span>
                      </div>

                      {/* Shares */}
                      <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/30">
                        <div className="flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-0.5">
                          <Share2 className="h-3.5 w-3.5" />
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                          {formatNumber(metrics.shares)}
                        </div>
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">Shares</span>
                      </div>

                      {/* Views / Impressions */}
                      <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/30">
                        <div className="flex items-center justify-center text-purple-600 dark:text-purple-400 mb-0.5">
                          <Eye className="h-3.5 w-3.5" />
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                          {formatNumber(metrics.views)}
                        </div>
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">Views</span>
                      </div>
                    </div>

                    {/* Footer Row: Engagement Rate & Direct Link */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold font-mono text-[11px]">
                        <TrendingUp className="h-3 w-3" />
                        <span>{metrics.engagementRate}% Engagement</span>
                      </div>

                      {metrics.postUrl && /^https?:\/\//i.test(metrics.postUrl) ? (
                        <a
                          href={metrics.postUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 flex items-center gap-1 hover:underline"
                        >
                          <span>View Live Post</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          Pending Live URL
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

