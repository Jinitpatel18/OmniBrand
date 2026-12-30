"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { useAppStore } from "@/store";
import { PanelLoader } from "@/components/ui/panel-loader";

import {
  AgentItem,
  AgentRunItem,
  AgentEscalationItem,
  AgentMode,
  AgentStatus,
} from "@/types";
const AgentCard = dynamic(
  () => import("@/features/ai-agents/components/AgentCard").then((m) => m.AgentCard),
  { ssr: false, loading: () => <PanelLoader /> }
);
const AgentDetailModal = dynamic(
  () => import("@/features/ai-agents/components/AgentDetailModal").then((m) => m.AgentDetailModal),
  { ssr: false }
);
const EscalationInbox = dynamic(
  () =>
    import("@/features/ai-agents/components/EscalationInbox").then((m) => m.EscalationInbox),
  { ssr: false, loading: () => <PanelLoader /> }
);
const SpendCapBanner = dynamic(
  () => import("@/features/ai-agents/components/SpendCapBanner").then((m) => m.SpendCapBanner),
  { ssr: false, loading: () => <PanelLoader /> }
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Bot,
  Brain,
  Inbox,
  Activity,
  Sparkles,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Clock,
  Layers,
  Search,
} from "lucide-react";

type AgentCentreTab = "ROSTER" | "ESCALATIONS" | "ACTIVITY";

export default function AiAgentCentrePage() {
  const { brands, activeBrandId, currentUser } = useAppStore();
  const activeBrand = brands.find((b) => b.id === activeBrandId) || brands[0];
  const resolverName = currentUser?.name || "Elena Rostova";

  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [runs, setRuns] = useState<AgentRunItem[]>([]);
  const [escalations, setEscalations] = useState<AgentEscalationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AgentCentreTab>("ROSTER");
  const [selectedAgent, setSelectedAgent] = useState<AgentItem | null>(null);
  const [actionAlert, setActionAlert] = useState<string | null>(null);
  const [launchAgentId, setLaunchAgentId] = useState<string>("");
  const [launchPrompt, setLaunchPrompt] = useState<string>("");
  const [isLaunching, setIsLaunching] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const [aRes, rRes, eRes] = await Promise.all([
        fetch("/api/ai-agents"),
        fetch("/api/ai-agents/runs"),
        fetch("/api/ai-agents/escalations"),
      ]);
      if (!aRes.ok || !rRes.ok || !eRes.ok) {
        setError("Failed to load agent centre data. Please retry.");
      }
      if (aRes.ok) {
        const d = await aRes.json();
        setAgents(d.agents || []);
      }
      if (rRes.ok) {
        const d = await rRes.json();
        setRuns(d.runs || []);
      }
      if (eRes.ok) {
        const d = await eRes.json();
        setEscalations(d.escalations || []);
      }
    } catch (err) {
      console.warn("Failed to fetch agent centre data", err);
      setError("Network error while loading agent centre data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Filter agents applicable to the active brand
  const brandAgents = useMemo(() => {
    if (!activeBrandId) return agents;
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return agents.filter((a) => {
      const scope = a.brandScope || [];
      if (scope.length === 0) return true;
      if (scope.includes(activeBrandId)) return true;
      if (UUID_RE.test(activeBrandId) && scope.every((s) => !UUID_RE.test(s))) return true;
      return false;
    });
  }, [agents, activeBrandId]);

  // IDs of agents visible for the active brand
  const visibleAgentIds = useMemo(() => new Set(brandAgents.map((a) => a.id)), [brandAgents]);

  // Runs and escalations filtered to visible agents
  const brandRuns = useMemo(() => runs.filter((r) => visibleAgentIds.has(r.agentId)), [runs, visibleAgentIds]);
  const brandEscalations = useMemo(
    () => escalations.filter((e) => visibleAgentIds.has(e.agentId)),
    [escalations, visibleAgentIds]
  );

  // Check which agents have reached their spend cap
  const cappedAgents = useMemo(() => {
    return brandAgents.filter((a) => a.spendToday >= a.spendCapDaily);
  }, [brandAgents]);

  // Total daily credit spend across all agents
  const totalDailyCredits = useMemo(() => {
    return brandAgents.reduce((sum, a) => sum + a.spendToday, 0);
  }, [brandAgents]);

  const totalDailyRuns = useMemo(() => {
    return brandAgents.reduce((sum, a) => sum + a.runsToday, 0);
  }, [brandAgents]);

  // Handlers
  const handleUpdateMode = async (agentId: string, mode: AgentMode) => {
    const targetAgent = agents.find((a) => a.id === agentId);
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, mode, updatedAt: new Date().toISOString() } : a))
    );
    try {
      await fetch("/api/ai-agents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: agentId, mode, updatedAt: new Date().toISOString() }),
      });
    } catch (err) {
      console.warn("Failed to update agent mode", err);
    }

    if (mode === "HUMAN_ONLY" && targetAgent) {
      const newEscalation: AgentEscalationItem = {
        id: `esc-auto-${Date.now().toString().slice(-4)}`,
        workspaceId: targetAgent.workspaceId,
        agentId: targetAgent.id,
        agentName: targetAgent.name,
        agentType: targetAgent.type,
        title: `${targetAgent.name} Switched to HUMAN_ONLY Autonomy Mode`,
        context: `${targetAgent.name} initiated action proposal while in HUMAN_ONLY mode. Full human sign-off mandatory before wire dispatch.`,
        proposedAction: `Authorize standard ${targetAgent.name} operational queue flight with manual verification stamp.`,
        reason: "Agent Mode set to HUMAN_ONLY: Policy gate routed task to Escalation Inbox.",
        status: "PENDING",
        slaDeadline: new Date(Date.now() + 1000 * 60 * 60).toISOString(),
        slaMinutesRemaining: 60,
        createdAt: new Date().toISOString(),
      };
      setEscalations((prev) => [newEscalation, ...prev]);
      try {
        await fetch("/api/ai-agents/escalations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newEscalation),
        });
      } catch (err) {
        console.warn("Failed to create escalation", err);
      }
      setActionAlert(`✓ ${targetAgent.name} switched to HUMAN_ONLY. Next action queued in Escalation Inbox.`);
      setTimeout(() => setActionAlert(null), 5000);
    } else {
      setActionAlert(`Updated ${targetAgent?.name} mode to ${mode}.`);
      setTimeout(() => setActionAlert(null), 3000);
    }
  };

  const handleToggleStatus = async (agentId: string) => {
    let nextStatus: AgentStatus = "ACTIVE";
    setAgents((prev) =>
      prev.map((a) => {
        if (a.id === agentId) {
          nextStatus = a.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
          return { ...a, status: nextStatus, updatedAt: new Date().toISOString() };
        }
        return a;
      })
    );
    try {
      await fetch("/api/ai-agents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: agentId, status: nextStatus, updatedAt: new Date().toISOString() }),
      });
    } catch (err) {
      console.warn("Failed to toggle agent status", err);
    }
  };

  const handleUpdateSpendCap = async (agentId: string, cap: number) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, spendCapDaily: cap, updatedAt: new Date().toISOString() } : a))
    );
    try {
      await fetch("/api/ai-agents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: agentId, spendCapDaily: cap, updatedAt: new Date().toISOString() }),
      });
    } catch (err) {
      console.warn("Failed to update spend cap", err);
    }
  };

  const handleIncreaseCap = async (agentId: string) => {
    let newCap = 0;
    setAgents((prev) =>
      prev.map((a) => {
        if (a.id === agentId) {
          newCap = a.spendCapDaily + 2500;
          return { ...a, spendCapDaily: newCap, status: "ACTIVE", updatedAt: new Date().toISOString() };
        }
        return a;
      })
    );
    try {
      await fetch("/api/ai-agents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: agentId, spendCapDaily: newCap, status: "ACTIVE", updatedAt: new Date().toISOString() }),
      });
    } catch (err) {
      console.warn("Failed to increase cap", err);
    }
    setActionAlert(`Increased daily spend cap by +2,500 credits. Agent re-activated.`);
    setTimeout(() => setActionAlert(null), 4000);
  };

  // Escalation actions
  const handleApproveEscalation = async (id: string) => {
    setEscalations((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, status: "APPROVED", resolvedAt: new Date().toISOString(), resolvedByName: resolverName } : e
      )
    );
    try {
      await fetch("/api/ai-agents/escalations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "APPROVED", resolvedAt: new Date().toISOString(), resolvedByName: resolverName }),
      });
    } catch (err) {
      console.warn("Failed to approve escalation", err);
    }
    setActionAlert("Action approved and queued for immediate flight dispatch.");
    setTimeout(() => setActionAlert(null), 3000);
  };

  const handleEditAndApproveEscalation = async (id: string, editedAction: string) => {
    setEscalations((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, status: "EDITED_APPROVED", editedAction, resolvedAt: new Date().toISOString(), resolvedByName: resolverName } : e
      )
    );
    try {
      await fetch("/api/ai-agents/escalations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "EDITED_APPROVED", editedAction, resolvedAt: new Date().toISOString(), resolvedByName: resolverName }),
      });
    } catch (err) {
      console.warn("Failed to edit/approve escalation", err);
    }
    setActionAlert("Action updated with editorial edits and authorized.");
    setTimeout(() => setActionAlert(null), 3000);
  };

  const handleRejectEscalation = async (id: string, reason: string) => {
    setEscalations((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, status: "REJECTED", rejectionReason: reason, resolvedAt: new Date().toISOString(), resolvedByName: resolverName } : e
      )
    );
    try {
      await fetch("/api/ai-agents/escalations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "REJECTED", rejectionReason: reason, resolvedAt: new Date().toISOString(), resolvedByName: resolverName }),
      });
    } catch (err) {
      console.warn("Failed to reject escalation", err);
    }
    setActionAlert("Proposed action rejected and discarded.");
    setTimeout(() => setActionAlert(null), 3000);
  };

  // Run an agent via AI and persist the run
  const handleRunAgent = async (agentId: string, input: string) => {
    const targetAgent = agents.find((a) => a.id === agentId);
    try {
      const res = await fetch("/api/ai-agents/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId, input }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setActionAlert(`Run failed: ${d?.title || d?.detail || res.status}`);
        setTimeout(() => setActionAlert(null), 4000);
        return;
      }
      const d = await res.json();
      if (d.run) {
        setRuns((prev) => [d.run, ...prev]);
      }
      // Refresh agent stats
      const aRes = await fetch("/api/ai-agents");
      if (aRes.ok) {
        const ad = await aRes.json();
        setAgents(ad.agents || []);
      }
      // Refresh escalations if a new one was created
      const eRes = await fetch("/api/ai-agents/escalations");
      if (eRes.ok) {
        const ed = await eRes.json();
        setEscalations(ed.escalations || []);
      }
      setActionAlert(`✓ ${targetAgent?.name || "Agent"} run completed.`);
      setTimeout(() => setActionAlert(null), 4000);
    } catch (err) {
      console.warn("Failed to run agent", err);
      setActionAlert("Failed to run agent.");
      setTimeout(() => setActionAlert(null), 4000);
    }
  };

  const pendingEscalationsCount = brandEscalations.filter((e) => e.status === "PENDING").length;

  if (loading && agents.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-sm text-slate-400">Loading agent centre...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <Bot className="h-6 w-6 text-[var(--brand-primary)]" />
              <span>AI Agent Centre</span>
            </h1>
            <Badge variant="brand" size="sm">
              {activeBrand?.name}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            Autonomous multi-agent orchestration engine. 9 specialized agents executing continuous creative synthesis, tone protection, schedule optimization, and customer engagement.
          </p>
        </div>

        {/* Global Fleet Telemetry */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold">ACTIVE FLEET</div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">{brandAgents.length} Agents Configured</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold">RUNS TODAY</div>
            <div className="text-xs font-bold text-sky-700 dark:text-cyan-400">{totalDailyRuns} Actions</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold">DAILY CREDITS</div>
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400 font-mono">
              {totalDailyCredits.toLocaleString()} cr
            </div>
          </div>
        </div>
      </div>

      {/* Spend Cap Reached Warning Banners */}
      <SpendCapBanner
        cappedAgents={cappedAgents}
        onIncreaseCap={handleIncreaseCap}
        onOpenDetail={(a) => setSelectedAgent(a)}
      />

      {/* Error Banner */}
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200 flex items-center gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchAll}
            className="ml-auto text-red-300 underline hover:text-red-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* Action Toast Alert */}
      {actionAlert && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{actionAlert}</span>
        </div>
      )}

      {/* Autonomous Workforce Quick Launcher */}
      {brandAgents.length > 0 && (
        <div className="p-4 rounded-2xl border border-indigo-500/20 bg-slate-900/50 backdrop-blur-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-indigo-400" />
              <span className="text-xs font-bold text-white">
                Autonomous Workforce Launcher (Tool-Using Agents)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  label: "SEO & GEO Watchdog",
                  type: "SEO_AGENT",
                  prompt: `Run a live SEO & GEO audit on ${activeBrand?.website || "https://omnibrand-ten.vercel.app"} and propose fixes.`,
                },
                {
                  label: "Campaign ROI Audit",
                  type: "ANALYTICS_AGENT",
                  prompt: "Audit recent campaign queue telemetry and recommend top-performing channel optimizations.",
                },
                {
                  label: "Social & CRM Lead Triage",
                  type: "LEAD_AGENT",
                  prompt: "Review connected social channels and CRM lead pipeline, and suggest next follow-up actions.",
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const matched =
                      brandAgents.find((a) => a.type === preset.type && a.status === "ACTIVE") ||
                      brandAgents[0];
                    if (matched) setLaunchAgentId(matched.id);
                    setLaunchPrompt(preset.prompt);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-mono bg-white/5 hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-200 border border-white/10 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const targetId = launchAgentId || brandAgents[0]?.id;
              if (!targetId || !launchPrompt.trim()) return;
              setIsLaunching(true);
              await handleRunAgent(targetId, launchPrompt.trim());
              setIsLaunching(false);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <select
              value={launchAgentId || brandAgents[0]?.id || ""}
              onChange={(e) => setLaunchAgentId(e.target.value)}
              className="sm:w-56 rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              {brandAgents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.mode})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={launchPrompt}
              onChange={(e) => setLaunchPrompt(e.target.value)}
              placeholder="Assign a live task to your AI agent (e.g. Audit https://clinicall.online for SEO & GEO)..."
              className="flex-1 rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <Button type="submit" variant="brand" size="sm" isLoading={isLaunching}>
              <Sparkles className="h-3.5 w-3.5 mr-1" />
              <span>{isLaunching ? "Running Tools..." : "Execute Agent"}</span>
            </Button>
          </form>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab("ROSTER")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === "ROSTER"
              ? "bg-[var(--brand-primary)] text-white shadow-sm font-bold"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/5"
          }`}
        >
          <Bot className="h-4 w-4" />
          <span>Agent Roster</span>
          <span className="text-[10px] opacity-80 font-mono">{brandAgents.length} Agents</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ESCALATIONS")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === "ESCALATIONS"
              ? "bg-[var(--brand-primary)] text-white shadow-sm font-bold"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/5"
          }`}
        >
          <Inbox className="h-4 w-4 text-amber-500 dark:text-amber-400" />
          <span>Escalation Inbox</span>
          {pendingEscalationsCount > 0 ? (
            <Badge className="bg-amber-500 text-white font-bold text-[10px] px-1.5 py-0">
              {pendingEscalationsCount}
            </Badge>
          ) : (
            <span className="text-[10px] font-mono text-slate-500">0</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ACTIVITY")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === "ACTIVITY"
              ? "bg-[var(--brand-primary)] text-white shadow-lg shadow-[var(--brand-primary)]/20"
              : "text-slate-400 hover:text-white hover:bg-white/5"
          }`}
        >
          <Activity className="h-4 w-4" />
          <span>Global Telemetry Stream</span>
          <span className="text-[10px] opacity-80 font-mono">{brandRuns.length} Runs</span>
        </button>
      </div>

      {/* TAB 1: AGENT ROSTER GRID (Exactly 9 Agents) */}
      {activeTab === "ROSTER" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {brandAgents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              onUpdateMode={handleUpdateMode}
              onToggleStatus={handleToggleStatus}
              onUpdateSpendCap={handleUpdateSpendCap}
              onOpenDetail={(a) => setSelectedAgent(a)}
              onRunAgent={handleRunAgent}
            />
          ))}
        </div>
      )}

      {/* TAB 2: ESCALATION INBOX */}
      {activeTab === "ESCALATIONS" && (
        <EscalationInbox
          escalations={brandEscalations}
          onApprove={handleApproveEscalation}
          onEditAndApprove={handleEditAndApproveEscalation}
          onReject={handleRejectEscalation}
        />
      )}

      {/* TAB 3: GLOBAL ACTIVITY STREAM */}
      {activeTab === "ACTIVITY" && (
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 backdrop-blur-xl p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Real-Time Agent Execution Feed
              </h3>
              <p className="text-xs text-slate-400">
                Audited telemetry logs capturing input stimuli, AI reasoning duration, token burns, and approval routing.
              </p>
            </div>
            <Badge variant="outline" className="border-emerald-500/30 text-emerald-400 bg-emerald-500/10 font-mono text-xs">
              Live Stream Active
            </Badge>
          </div>

          <div className="space-y-3">
            {brandRuns.slice(0, 15).map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl border border-white/5 bg-slate-950/60 hover:border-white/15 transition-all space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] font-mono border-white/10 text-slate-300">
                      {r.agentName}
                    </Badge>
                    <span className="font-semibold text-white">{r.input}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      className={`text-[9px] ${
                        r.outcome === "SUCCESS"
                          ? "bg-emerald-950/70 border-emerald-500/30 text-emerald-300"
                          : r.outcome === "ESCALATED"
                          ? "bg-amber-950/70 border-amber-500/30 text-amber-300"
                          : "bg-red-950/70 border-red-500/30 text-red-300"
                      }`}
                    >
                      {r.outcome}
                    </Badge>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(r.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                <p className="text-slate-300 text-[11px] leading-relaxed">
                  {r.outputSummary}
                </p>

                {Array.isArray((r as any).metadata?.toolsUsed) &&
                  (r as any).metadata.toolsUsed.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-mono text-slate-500">Tools Used:</span>
                      {(r as any).metadata.toolsUsed.map((tool: string) => (
                        <span
                          key={tool}
                          className="px-2 py-0.5 rounded text-[9px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}

                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                  <span>Tokens: {r.tokensUsed} • Credits: {r.creditsCost} cr • Latency: {r.durationMs}ms</span>
                  <span className="text-[var(--brand-primary)] font-sans">
                    Reasoning: {r.decisionExplanation.slice(0, 75)}...
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Agent Detail Modal (Tabs: Configuration, Activity Log, Decisions, Guardrails) */}
      <AgentDetailModal
        agent={selectedAgent}
        runs={runs}
        onClose={() => setSelectedAgent(null)}
        onUpdateMode={handleUpdateMode}
        onUpdateSpendCap={handleUpdateSpendCap}
        onRunAgent={handleRunAgent}
      />
    </div>
  );
}
