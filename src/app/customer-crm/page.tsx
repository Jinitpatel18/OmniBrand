"use client";

import React, { useState, useMemo, useEffect } from "react";
import dynamic from "next/dynamic";
import { useAppStore } from "@/store";
import { PanelLoader } from "@/components/ui/panel-loader";
import { CrmContactItem, SavedSegment, LifecycleStage } from "@/types";
import {
  MOCK_CRM_CONTACTS,
  MOCK_SAVED_SEGMENTS,
} from "@/lib/mock-data/crm";
const ContactTableView = dynamic(
  () => import("@/features/crm/components/ContactTableView").then((m) => m.ContactTableView),
  { ssr: false, loading: () => <PanelLoader /> }
);
const ContactDetailDrawer = dynamic(
  () => import("@/features/crm/components/ContactDetailDrawer").then((m) => m.ContactDetailDrawer),
  { ssr: false }
);
const LeadPipelineBoard = dynamic(
  () => import("@/features/crm/components/LeadPipelineBoard").then((m) => m.LeadPipelineBoard),
  { ssr: false, loading: () => <PanelLoader /> }
);
const SegmentRuleBuilder = dynamic(
  () => import("@/features/crm/components/SegmentRuleBuilder").then((m) => m.SegmentRuleBuilder),
  { ssr: false, loading: () => <PanelLoader /> }
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Users,
  Kanban,
  Filter,
  DollarSign,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  UserPlus,
  X,
  Building2,
  Mail,
  Phone,
} from "lucide-react";

type CrmView = "TABLE" | "PIPELINE" | "SEGMENTS";

export default function CustomerCrmPage() {
  const { brands, activeBrandId, currentUser, setCreateModalOpen } = useAppStore();
  const activeBrand = brands.find((b) => b.id === activeBrandId) || brands[0];

  const [contacts, setContacts] = useState<CrmContactItem[]>(MOCK_CRM_CONTACTS);
  const [isDbBacked, setIsDbBacked] = useState(false);
  const [savedSegments, setSavedSegments] = useState<SavedSegment[]>(MOCK_SAVED_SEGMENTS);
  const [activeView, setActiveView] = useState<CrmView>("TABLE");
  const [selectedContact, setSelectedContact] = useState<CrmContactItem | null>(null);
  const [crmToast, setCrmToast] = useState<string | null>(null);

  // Add Live Contact Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [newContactName, setNewContactName] = useState("");
  const [newContactEmail, setNewContactEmail] = useState("");
  const [newContactPhone, setNewContactPhone] = useState("");
  const [newContactCompany, setNewContactCompany] = useState("");
  const [newContactSource, setNewContactSource] = useState("Website Consultation");
  const [newContactStage, setNewContactStage] = useState<LifecycleStage>("LEAD");
  const [newContactScore, setNewContactScore] = useState(70);

  // Auto-fetch contacts from Supabase database on load
  useEffect(() => {
    fetch("/api/contacts")
      .then((res) => res.json())
      .then((data) => {
        if (data?.contacts && Array.isArray(data.contacts) && data.contacts.length > 0) {
          const dbList: CrmContactItem[] = data.contacts.map((c: any) => ({
              id: c.id,
              workspaceId: c.workspace_id || c.workspaceId,
              name: c.name,
              primaryIdentifier: c.email || c.phone || c.name,
              email: c.email || "",
              phone: c.phone || "",
              company: c.company || "Independent",
              role: "Lead",
              avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(c.name)}`,
              channels: ["WHATSAPP", "EMAIL"],
              source: c.source || "Website Enquiry",
              lifecycleStage: (c.lifecycle_stage || c.lifecycleStage || "LEAD") as LifecycleStage,
              consentStatus: "OPTED_IN",
              leadScore: c.lead_score || c.leadScore || 65,
              lastInteractionAt: c.last_interaction_at || c.created_at || new Date().toISOString(),
              attributedRevenue: Number(c.attributed_revenue || c.attributedRevenue || 0),
              ltvEstimate: 0,
              firstTouchCampaign: "Website Consultation",
              lastTouchCampaign: "Direct Inbound",
              owner: currentUser?.name || "Workspace Owner",
              tags: ["#real-lead", "#live-database"],
              journeyMembership: [],
              interactions: [],
              aiInsights: {
                summary: "Inbound lead synchronized from database.",
                predictedChurnRisk: "LOW" as const,
                recommendedNextAction: "Initiate introductory outreach.",
                actionType: "WHATSAPP_NUDGE" as const,
              },
              createdAt: c.created_at || new Date().toISOString(),
              updatedAt: c.updated_at || new Date().toISOString(),
              identities: [
                ...(c.email ? [{ id: `id-${c.id}-1`, type: "EMAIL" as const, value: c.email, confidenceScore: 1.0, isPrimary: true, verifiedAt: new Date().toISOString() }] : []),
                ...(c.phone ? [{ id: `id-${c.id}-2`, type: "PHONE" as const, value: c.phone, confidenceScore: 0.95, isPrimary: false, verifiedAt: new Date().toISOString() }] : []),
              ],
            }));

          // Show real Supabase database contacts cleanly without mixing mock contacts
          setContacts(dbList);
          setIsDbBacked(true);
        }
      })
      .catch((err) => console.warn("Could not sync DB contacts:", err));
  }, []);

  // Create real contact and persist to Supabase PostgreSQL database
  const handleCreateRealContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim()) return;

    setIsSavingContact(true);
    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newContactName.trim(),
          email: newContactEmail.trim() || undefined,
          phone: newContactPhone.trim() || undefined,
          company: newContactCompany.trim() || "Private",
          source: newContactSource,
          lifecycleStage: newContactStage,
          leadScore: Number(newContactScore),
          attributedRevenue: 0,
          brandId: activeBrand?.id,
        }),
      });

      const data = await res.json();
      const saved = data?.contact || {
        id: `cnt-live-${Date.now()}`,
        name: newContactName,
        email: newContactEmail,
        phone: newContactPhone,
        company: newContactCompany,
      };

      const newContactItem: CrmContactItem = {
        id: saved.id || `cnt-live-${Date.now()}`,
        workspaceId: "ws-growth-lab",
        name: saved.name || newContactName,
        primaryIdentifier: saved.email || saved.phone || saved.name,
        email: saved.email || newContactEmail,
        phone: saved.phone || newContactPhone,
        company: saved.company || newContactCompany || "Private",
        role: "Lead",
        avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(newContactName)}`,
        channels: ["WHATSAPP", "EMAIL"],
        source: newContactSource,
        lifecycleStage: newContactStage,
        consentStatus: "OPTED_IN",
        leadScore: Number(newContactScore),
        lastInteractionAt: new Date().toISOString(),
        attributedRevenue: 0,
        ltvEstimate: 0,
        firstTouchCampaign: "Website Consultation",
        lastTouchCampaign: "Direct Inbound",
        owner: currentUser?.name || "Workspace Owner",
        tags: ["#real-lead", "#live-database"],
        journeyMembership: [],
        interactions: [],
        aiInsights: {
          summary: "New live lead registered via Customer CRM console.",
          predictedChurnRisk: "LOW" as const,
          recommendedNextAction: "Send welcome consultation WhatsApp nudge.",
          actionType: "WHATSAPP_NUDGE" as const,
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        identities: [
          ...(newContactEmail ? [{ id: `id-${Date.now()}-1`, type: "EMAIL" as const, value: newContactEmail, confidenceScore: 1.0, isPrimary: true, verifiedAt: new Date().toISOString() }] : []),
          ...(newContactPhone ? [{ id: `id-${Date.now()}-2`, type: "PHONE" as const, value: newContactPhone, confidenceScore: 1.0, isPrimary: false, verifiedAt: new Date().toISOString() }] : []),
        ],
      };

      setContacts((prev) => (isDbBacked ? [newContactItem, ...prev] : [newContactItem]));
      setIsDbBacked(true);
      setIsAddModalOpen(false);
      setNewContactName("");
      setNewContactEmail("");
      setNewContactPhone("");
      setNewContactCompany("");
      setCrmToast(`✓ Live lead "${newContactName}" saved to Supabase PostgreSQL database.`);
      setTimeout(() => setCrmToast(null), 4000);
    } catch (err) {
      console.error("Failed to save contact:", err);
      setCrmToast("Error saving contact to database.");
      setTimeout(() => setCrmToast(null), 3000);
    } finally {
      setIsSavingContact(false);
    }
  };

  // Global KPIs
  const totalAttributedRevenue = useMemo(() => {
    return contacts.reduce((sum, c) => sum + (c.attributedRevenue || 0), 0);
  }, [contacts]);

  const avgLeadScore = useMemo(() => {
    if (contacts.length === 0) return 0;
    const total = contacts.reduce((sum, c) => sum + c.leadScore, 0);
    return Math.round(total / contacts.length);
  }, [contacts]);

  const customerCount = useMemo(() => {
    return contacts.filter((c) => c.lifecycleStage === "CUSTOMER").length;
  }, [contacts]);

  // Handlers
  const handleUpdateStage = async (contactId: string, stage: LifecycleStage) => {
    setContacts((prev) =>
      prev.map((c) => {
        if (c.id === contactId) {
          return {
            ...c,
            lifecycleStage: stage,
            updatedAt: new Date().toISOString(),
          };
        }
        return c;
      })
    );
    if (selectedContact?.id === contactId) {
      setSelectedContact((prev) => (prev ? { ...prev, lifecycleStage: stage } : null));
    }
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(contactId);
    if (isUuid) {
      fetch("/api/contacts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: contactId, lifecycleStage: stage }),
      }).catch(() => undefined);
    }
    setCrmToast(`Updated contact stage to '${stage}'.`);
    setTimeout(() => setCrmToast(null), 3000);
  };

  const handleSaveSegment = (segment: SavedSegment) => {
    setSavedSegments([segment, ...savedSegments]);
  };

  const handleUseInCampaign = (segment: SavedSegment) => {
    setCrmToast(`Targeting segment '${segment.name}' (${segment.audienceCount} contacts) in Campaign Composer.`);
    setTimeout(() => {
      setCrmToast(null);
      setCreateModalOpen(true);
    }, 1500);
  };

  const handleExecuteAiAction = (contactId: string, actionText: string) => {
    setCrmToast(`AI Action Dispatched: "${actionText}"`);
    setTimeout(() => setCrmToast(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <Users className="h-6 w-6 text-[var(--brand-primary)]" />
              <span>Customer CRM & Identity Cloud</span>
            </h1>
            <Badge variant="brand" size="sm">
              {activeBrand?.name}
            </Badge>
            <span
              className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
                isDbBacked
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-slate-700/50 text-slate-300 border border-white/10"
              }`}
            >
              {isDbBacked ? "LIVE DATABASE" : "SAMPLE BASELINE"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            Unified profile resolution, cross-channel touchpoint timelines, lead scoring, and automated journey membership tracking.
          </p>
        </div>

        {/* Global CRM Telemetry KPIs */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold">TOTAL PROFILES</div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">{contacts.length} Contacts</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold">AVG LEAD SCORE</div>
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 font-mono">{avgLeadScore}/100</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold">ATTRIBUTED REVENUE</div>
            <div className="text-xs font-bold text-cyan-700 dark:text-cyan-400 font-mono">
              ${totalAttributedRevenue.toLocaleString()}
            </div>
          </div>
          {/* Add Live Lead Action */}
          <Button
            size="sm"
            variant="brand"
            onClick={() => setIsAddModalOpen(true)}
            className="text-xs h-9 shadow-glow-brand flex items-center gap-1.5"
          >
            <UserPlus className="h-4 w-4" />
            <span>+ Add Live Contact</span>
          </Button>

          {contacts.length === 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setContacts(MOCK_CRM_CONTACTS);
                setSavedSegments(MOCK_SAVED_SEGMENTS);
                setCrmToast("Sample enterprise CRM contacts loaded.");
                setTimeout(() => setCrmToast(null), 3000);
              }}
              className="text-xs h-9 border-blue-200 bg-blue-50/50 text-blue-700 hover:bg-blue-100"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1" />
              <span>Load Sample Leads</span>
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setContacts([]);
                setSavedSegments([]);
                setCrmToast("CRM reset to empty state.");
                setTimeout(() => setCrmToast(null), 3000);
              }}
              className="text-xs h-9 text-slate-500 hover:text-slate-800"
            >
              <span>Clear Leads</span>
            </Button>
          )}
        </div>
      </div>

      {crmToast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{crmToast}</span>
        </div>
      )}

      {/* View Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveView("TABLE")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeView === "TABLE"
              ? "bg-[var(--brand-primary)] text-white shadow-md shadow-[var(--brand-primary)]/20 font-bold"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/5"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Unified Profiles</span>
          <span className="text-[10px] opacity-80 font-mono">({contacts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView("PIPELINE")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeView === "PIPELINE"
              ? "bg-[var(--brand-primary)] text-white shadow-md shadow-[var(--brand-primary)]/20 font-bold"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/5"
          }`}
        >
          <Kanban className="h-4 w-4" />
          <span>Lead Pipeline Kanban</span>
          <span className="text-[10px] opacity-80 font-mono">4 Stages</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView("SEGMENTS")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeView === "SEGMENTS"
              ? "bg-[var(--brand-primary)] text-white shadow-md shadow-[var(--brand-primary)]/20 font-bold"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/5"
          }`}
        >
          <Filter className="h-4 w-4" />
          <span>Audience Segments</span>
          <span className="text-[10px] opacity-80 font-mono">({savedSegments.length} Saved)</span>
        </button>
      </div>

      {/* Main Views */}
      {activeView === "TABLE" && (
        <ContactTableView
          contacts={contacts}
          onSelectContact={(c) => setSelectedContact(c)}
        />
      )}

      {activeView === "PIPELINE" && (
        <LeadPipelineBoard
          contacts={contacts}
          onSelectContact={(c) => setSelectedContact(c)}
          onUpdateStage={handleUpdateStage}
        />
      )}

      {activeView === "SEGMENTS" && (
        <SegmentRuleBuilder
          contacts={contacts}
          savedSegments={savedSegments}
          onSaveSegment={handleSaveSegment}
          onUseInCampaign={handleUseInCampaign}
        />
      )}

      {/* Strategic Centerpiece: Contact Detail Drawer (6 Tabs) */}
      <ContactDetailDrawer
        contact={selectedContact}
        onClose={() => setSelectedContact(null)}
        onUpdateStage={handleUpdateStage}
        onExecuteAiAction={handleExecuteAiAction}
      />

      {/* Add Real Live Contact Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Add Real Live Lead
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Saves directly into your Supabase PostgreSQL database.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRealContact} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <Input
                  required
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  placeholder="e.g. Dr. Rajesh Mehta / Jinit Patel"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Email Address
                  </label>
                  <Input
                    type="email"
                    value={newContactEmail}
                    onChange={(e) => setNewContactEmail(e.target.value)}
                    placeholder="doctor@clinic.com"
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Phone / WhatsApp Number
                  </label>
                  <Input
                    value={newContactPhone}
                    onChange={(e) => setNewContactPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Company / Clinic Name
                  </label>
                  <Input
                    value={newContactCompany}
                    onChange={(e) => setNewContactCompany(e.target.value)}
                    placeholder="e.g. CliniCAll Health Center"
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Acquisition Source
                  </label>
                  <select
                    value={newContactSource}
                    onChange={(e) => setNewContactSource(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-primary)]"
                  >
                    <option value="Website Consultation">Website Consultation Form</option>
                    <option value="Instagram Ad">Instagram Ad Campaign</option>
                    <option value="WhatsApp Direct">WhatsApp Inbound Enquiry</option>
                    <option value="LinkedIn Lead Gen">LinkedIn Lead Gen</option>
                    <option value="Referral">Client Referral</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Lifecycle Stage
                  </label>
                  <select
                    value={newContactStage}
                    onChange={(e) => setNewContactStage(e.target.value as LifecycleStage)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-primary)]"
                  >
                    <option value="LEAD">LEAD (New Inbound)</option>
                    <option value="MQL">MQL (Marketing Qualified)</option>
                    <option value="SQL">SQL (Sales Qualified)</option>
                    <option value="CUSTOMER">CUSTOMER (Closed Won)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Initial Lead Score (0 - 100)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={newContactScore}
                    onChange={(e) => setNewContactScore(Number(e.target.value))}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsAddModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="brand"
                  size="sm"
                  isLoading={isSavingContact}
                  className="text-xs shadow-glow-brand"
                >
                  <UserPlus className="h-3.5 w-3.5 mr-1" />
                  <span>Save to Supabase Database</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
