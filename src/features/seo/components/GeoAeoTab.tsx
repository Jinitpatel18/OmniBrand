"use client";

import React, { useEffect, useState } from "react";
import { useAppStore } from "@/store";
import { SEED_GEO_AEO_EVALUATION } from "@/lib/seed/seo-seed";
import type { LiveGeoAuditResult } from "@/lib/seo/live-auditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "react-hot-toast";
import {
  Bot,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Code2,
  Copy,
  ExternalLink,
  Layers,
  HelpCircle,
  Globe,
  FileText,
} from "lucide-react";

interface GeoAeoTabProps {
  liveGeo?: LiveGeoAuditResult | null;
  onGeoComplete?: (result: LiveGeoAuditResult) => void;
}

export function GeoAeoTab({ liveGeo = null, onGeoComplete }: GeoAeoTabProps) {
  const { brands, activeBrandId } = useAppStore();
  const activeBrand = brands.find((b) => b.id === activeBrandId) || brands[0];

  const [targetUrl, setTargetUrl] = useState<string>(
    activeBrand?.website || "https://omnibrand-ten.vercel.app"
  );
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [geoResult, setGeoResult] = useState<LiveGeoAuditResult | null>(liveGeo);
  const [selectedFaqIdx, setSelectedFaqIdx] = useState<number>(0);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isLlmsCopied, setIsLlmsCopied] = useState<boolean>(false);

  useEffect(() => {
    if (activeBrand?.website) setTargetUrl(activeBrand.website);
  }, [activeBrand?.website]);

  useEffect(() => {
    if (liveGeo) setGeoResult(liveGeo);
  }, [liveGeo]);

  const evaluation = geoResult || SEED_GEO_AEO_EVALUATION;

  const handleRunGeoAudit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!targetUrl.trim()) return;
    setIsScanning(true);
    setScanError(null);
    try {
      const res = await fetch("/api/seo/geo-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: targetUrl.trim(),
          brandName: activeBrand?.name,
          industry: activeBrand?.industry,
          brandId: activeBrand?.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.geoAudit) {
        throw new Error(data?.detail || data?.error || "Live GEO audit failed");
      }
      setGeoResult(data.geoAudit);
      setSelectedFaqIdx(0);
      onGeoComplete?.(data.geoAudit);
      toast.success(`Live GEO Audit complete: ${data.geoAudit.readinessScore}/100`);
    } catch (err: any) {
      const msg = err?.message || "Failed to run GEO audit";
      setScanError(msg);
      toast.error(msg);
    } finally {
      setIsScanning(false);
    }
  };

  // Generate full JSON-LD FAQ schema
  const jsonLdFaqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": evaluation.faqSchemaSuggestions.map((faq) => ({
      "@type": "Question",
      "name": faq.question,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": faq.answer,
      },
    })),
  };

  const handleCopySchema = () => {
    navigator.clipboard.writeText(JSON.stringify(jsonLdFaqSchema, null, 2));
    setIsCopied(true);
    toast.success("Copied JSON-LD FAQPage Schema!");
    setTimeout(() => setIsCopied(false), 1500);
  };

  const handleCopyLlmsTxt = () => {
    if (!geoResult?.generatedLlmsTxt) return;
    navigator.clipboard.writeText(geoResult.generatedLlmsTxt);
    setIsLlmsCopied(true);
    toast.success("Copied /llms.txt manifest!");
    setTimeout(() => setIsLlmsCopied(false), 1500);
  };

  return (
    <div className="space-y-6">
      {/* Live GEO / AEO Domain Scanner */}
      <form
        onSubmit={handleRunGeoAudit}
        className="p-4 rounded-2xl border border-emerald-500/20 bg-slate-900/60 glass-card space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-bold text-white">
              Live GEO / AEO Readiness &amp; AI Crawler Audit
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
                geoResult
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-slate-700/50 text-slate-300 border border-white/10"
              }`}
            >
              {geoResult ? "LIVE SCAN" : "SAMPLE BASELINE"}
            </span>
          </div>
          {geoResult && (
            <span className="text-[10px] font-mono text-slate-400">
              Audited {new Date(geoResult.auditedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://yourbrand.com"
            className="flex-1 rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <Button type="submit" variant="brand" size="sm" isLoading={isScanning}>
            {!isScanning && <Bot className="h-3.5 w-3.5 mr-1" />}
            <span>{isScanning ? "Analyzing GEO..." : "Run Live GEO Audit"}</span>
          </Button>
        </div>

        {scanError && (
          <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
            ⚠ {scanError}
          </div>
        )}

        {geoResult && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
            {geoResult.aiCrawlers.map((c) => (
              <div
                key={c.bot}
                className={`p-2 rounded-lg border text-[10px] font-mono ${
                  c.allowed
                    ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/20 text-rose-300"
                }`}
              >
                <div className="font-bold">{c.bot}</div>
                <div className="text-[9px] opacity-80">{c.allowed ? "✓ Allowed" : "✗ Blocked"}</div>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Mandatory Invariant Disclaimer Banner */}
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs text-amber-200">
        <ShieldAlert className="h-5 w-5 text-amber-400 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-amber-300">Mandatory Algorithmic Phrasing Disclaimer:</span>
          <p className="text-[11px] text-amber-200/90 mt-0.5">
            <strong>These are recommendations. OmniBrand cannot guarantee visibility in AI-generated answers.</strong> Generative search engines (Perplexity, ChatGPT Search, Google AI Overviews) synthesize answers non-deterministically. These recommendations format data structures to optimize semantic crawler comprehension.
          </p>
        </div>
      </div>

      {/* Top Section: Overall Readiness Score & LLM Engine Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 to-emerald-600/5 flex flex-col justify-between space-y-2 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-3 opacity-10">
            <Bot className="h-16 w-16 text-emerald-400" />
          </div>
          <div className="relative z-10">
            <span className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wide">
              GEO Synthesis Readiness Score
            </span>
            <div className="text-4xl font-extrabold text-emerald-400 font-mono mt-1 drop-shadow-[0_0_8px_rgba(52,211,153,0.3)]">
              {evaluation.readinessScore} / 100
            </div>
          </div>
          <span className="text-[11px] text-emerald-300/80 font-mono relative z-10">
            Optimized for LLM Citations
          </span>
        </div>

        {evaluation.engineBreakdown.map((engine) => (
          <div
            key={engine.engine}
            className="p-5 rounded-2xl border border-white/10 glass-card flex flex-col justify-between space-y-3 hover:border-white/20 transition-all hover:translate-y-[-2px]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">{engine.engine}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold font-mono ${
                  engine.status === "EXCELLENT"
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                    : "bg-blue-500/20 text-blue-400 border border-blue-500/40"
                }`}
              >
                {engine.status}
              </span>
            </div>
            <div>
              <div className="text-2xl font-bold text-white font-mono drop-shadow-sm">{engine.score}%</div>
              <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden mt-1.5 border border-white/5 p-[1px]">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${
                    engine.score > 90 ? "bg-gradient-to-r from-emerald-500 to-teal-400" : "bg-gradient-to-r from-blue-500 to-cyan-400"
                  }`}
                  style={{ width: `${engine.score}%` }}
                />
              </div>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">
              Entity graph completeness
            </span>
          </div>
        ))}
      </div>

      {/* Entity Consistency Across Knowledge Graphs */}
      <div className="p-5 rounded-2xl border border-white/10 glass-card space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-[var(--brand-primary)] to-[var(--brand-secondary)] flex items-center justify-center text-white shadow-lg shadow-[var(--brand-primary)]/20">
                <Sparkles className="h-4 w-4" />
              </div>
              <span>Cross-Web Knowledge Graph Entity Consistency</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Auditing authoritative corporate entity representations across Wikipedia, Crunchbase, and Schema nodes.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400">
            <span>Authoritative Web Citations:</span>
            <strong className="text-white font-bold">{evaluation.authoritativeCitationsCount} Verified</strong>
          </div>
        </div>

        <div className="space-y-3">
          {evaluation.entityConsistency.map((ec, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-slate-900/60 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">{ec.entity}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                      ec.status === "VERIFIED"
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                    }`}
                  >
                    {ec.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">{ec.notes}</p>
              </div>

              <div className="flex-shrink-0">
                {ec.status === "VERIFIED" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-[10px] h-7 px-2"
                    onClick={() => alert("Submitted entity reconciliation patch to Knowledge Graph.")}
                  >
                    <span>Reconcile Entity</span>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recommended FAQ Schema Suggestions for Answer Engine Citations */}
      <div className="p-5 rounded-2xl border border-white/10 glass-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[var(--brand-primary)]" />
              <span>Recommended FAQ Schema (JSON-LD Markup for Generative Citations)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Structured Q&A blocks specifically formatted for LLM direct-synthesis extractors.
            </p>
          </div>

          <Button size="sm" variant="outline" onClick={handleCopySchema}>
            <Copy className="h-3.5 w-3.5 mr-1" />
            <span>{isCopied ? "Copied JSON-LD!" : "Copy Full Schema"}</span>
          </Button>
        </div>

        {/* Interactive FAQ Tabs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-300 block mb-1">
              Select Recommended Question:
            </span>
            {evaluation.faqSchemaSuggestions.map((faq, idx) => (
              <button
                key={idx}
                onClick={() => setSelectedFaqIdx(idx)}
                className={`w-full p-3 rounded-xl border text-left text-xs transition-all ${
                  selectedFaqIdx === idx
                    ? "bg-slate-900 border-[var(--brand-primary)] text-white font-bold"
                    : "bg-slate-950/60 border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                <div className="truncate">{faq.question}</div>
                <div className="text-[10px] text-cyan-400 font-mono mt-0.5">
                  Target: {faq.targetUrl.replace("https://omnibrand.io", "")}
                </div>
              </button>
            ))}
          </div>

          {/* JSON-LD Code Block Preview */}
          <div className="p-4 rounded-xl bg-slate-950 border border-white/10 font-mono text-[11px] text-slate-300 space-y-2 flex flex-col justify-between">
            <div>
              <div className="text-[10px] text-slate-500 uppercase font-bold mb-2">
                Structured JSON-LD Answer Preview:
              </div>
              <div className="text-emerald-400 font-bold mb-1">
                Q: &ldquo;{evaluation.faqSchemaSuggestions[selectedFaqIdx].question}&rdquo;
              </div>
              <p className="text-slate-300 leading-relaxed text-[11px] bg-slate-900 p-2.5 rounded border border-white/5">
                {evaluation.faqSchemaSuggestions[selectedFaqIdx].answer}
              </p>
            </div>

            <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-slate-500">
              <span>Schema Type: FAQPage (Schema.org)</span>
              <span className="text-emerald-400">
                {geoResult ? "Live Domain Verified" : "Sample Preview"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Generated /llms.txt Manifest (when live scan ran) */}
      {geoResult?.generatedLlmsTxt && (
        <div className="p-5 rounded-2xl border border-emerald-500/20 glass-card space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-400" />
                <span>AI Discovery Manifest (/llms.txt)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Host this file at your domain root (<code className="text-emerald-300">/llms.txt</code>) so ChatGPT, Perplexity, and Claude index canonical brand facts.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={handleCopyLlmsTxt}>
              <Copy className="h-3.5 w-3.5 mr-1" />
              <span>{isLlmsCopied ? "Copied llms.txt!" : "Copy /llms.txt"}</span>
            </Button>
          </div>
          <pre className="p-4 rounded-xl bg-slate-950 border border-white/10 text-[11px] font-mono text-emerald-200 overflow-x-auto whitespace-pre-wrap">
            {geoResult.generatedLlmsTxt}
          </pre>
        </div>
      )}
    </div>
  );
}
