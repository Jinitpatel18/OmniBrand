"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Facebook, Instagram, Link2, Unplug, Send, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { useAppStore } from "@/store";

interface MetaAccount {
  id: string;
  platform: string;
  page_name?: string | null;
  username?: string | null;
  status: string;
  token_expires_at?: string | null;
}

/**
 * Direct Meta (Facebook + Instagram) connection panel.
 * Connect -> /api/meta/connect (OAuth dialog) -> /api/meta/callback
 * stores encrypted tokens. Test publish -> POST /api/meta/publish.
 * Scheduled publishing uses POST /api/publish with scheduledAt.
 */
export function MetaConnectPanel() {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const [accounts, setAccounts] = useState<MetaAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [publishing, setPublishing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedFbId, setSelectedFbId] = useState<string>("");
  const [selectedIgId, setSelectedIgId] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/meta/accounts`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load Meta accounts");
      const list: MetaAccount[] = data.accounts ?? [];
      setAccounts(list);
      const fbList = list.filter((a) => a.platform === "FACEBOOK" && a.status === "CONNECTED");
      const igList = list.filter((a) => a.platform === "INSTAGRAM" && a.status === "CONNECTED");
      if (fbList.length > 0) setSelectedFbId((prev) => prev || fbList[0].id);
      if (igList.length > 0) setSelectedIgId((prev) => prev || igList[0].id);
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Could not load Meta accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Surface OAuth callback results (?meta_connected= / ?meta_error=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("meta_connected");
    const err = params.get("meta_error");
    if (connected) setNotice(`Connected: ${connected}`);
    if (err) {
      if (err === "no_facebook_pages_found") {
        setError(
          "No Facebook Pages were granted. Click 'Connect Meta accounts' -> click 'Edit settings' in the Facebook popup -> select your Page (e.g. OmniBrand Test) & Instagram account, then Continue."
        );
      } else if (err === "sign_in_required") {
        setError(
          "Please sign in with your real account (/signin) before connecting Meta. Local dev fallback workspace (ws-prod-01) cannot store live OAuth tokens."
        );
      } else {
        setError(`Meta connection failed (${err}). See docs/meta-setup-guide.md.`);
      }
    }
    if (connected || err) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  async function disconnect(id: string) {
    const res = await fetch(`/api/meta/accounts?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) load();
  }

  async function testPublish(platform: "FACEBOOK" | "INSTAGRAM") {
    if (!caption.trim()) return;
    setPublishing(platform);
    setNotice(null);
    try {
      const socialAccountId = platform === "FACEBOOK" ? selectedFbId : selectedIgId;
      const res = await fetch(`/api/meta/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          caption: caption.trim(),
          ...(socialAccountId ? { socialAccountId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setNotice(`Posted to ${platform}: ${data.url || data.postId}`);
        setCaption("");
      } else {
        setError(data.error || "Publish failed");
      }
    } catch (e: any) {
      setError(e?.message || "Publish failed");
    } finally {
      setPublishing(null);
    }
  }

  const ws = "";

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Facebook className="h-4 w-4 text-blue-600" />
          Meta — Facebook Pages &amp; Instagram
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded-full">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Direct Graph API
          </span>
        </h3>
        <a
          href={`/api/meta/connect?platform=BOTH${ws}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2"
        >
          <Link2 className="h-3.5 w-3.5" /> Connect Meta accounts
        </a>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-800 dark:text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading connections…</p>
      ) : accounts.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No Meta accounts connected yet. Click <b>Connect Meta accounts</b>, sign in to Facebook, and pick the
          Facebook Page linked to your Instagram Professional account. Scheduled posts then publish via the worker.
        </p>
      ) : (
        <ul className="space-y-2">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                {a.platform === "INSTAGRAM" ? <Instagram className="h-4 w-4 text-pink-600" /> : <Facebook className="h-4 w-4 text-blue-600" />}
                {a.platform === "INSTAGRAM" ? `@${a.username ?? a.page_name ?? "Instagram"}` : a.page_name ?? "Facebook Page"}
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${a.status === "CONNECTED" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {a.status}
                </span>
              </span>
              <button onClick={() => disconnect(a.id)} className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:text-red-700">
                <Unplug className="h-3.5 w-3.5" /> Disconnect
              </button>
            </li>
          ))}
        </ul>
      )}

      {accounts.some((a) => a.status === "CONNECTED") && (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {accounts.some((a) => a.platform === "FACEBOOK" && a.status === "CONNECTED") && (
              <select
                value={selectedFbId}
                onChange={(e) => setSelectedFbId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
              >
                {accounts
                  .filter((a) => a.platform === "FACEBOOK" && a.status === "CONNECTED")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      FB Page: {a.page_name || "Facebook Page"}
                    </option>
                  ))}
              </select>
            )}
            {accounts.some((a) => a.platform === "INSTAGRAM" && a.status === "CONNECTED") && (
              <select
                value={selectedIgId}
                onChange={(e) => setSelectedIgId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
              >
                {accounts
                  .filter((a) => a.platform === "INSTAGRAM" && a.status === "CONNECTED")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      IG: @{a.username || a.page_name || "Instagram"}
                    </option>
                  ))}
              </select>
            )}
          </div>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={2}
            placeholder="Write a test post caption… (Instagram needs a media URL via the composer/scheduler)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              disabled={!caption.trim() || publishing !== null}
              onClick={() => testPublish("FACEBOOK")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold px-3 py-2 disabled:opacity-50"
            >
              {publishing === "FACEBOOK" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Post now to Facebook
            </button>
            <button
              disabled={!caption.trim() || publishing !== null}
              onClick={() => testPublish("INSTAGRAM")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-pink-600 text-white text-xs font-bold px-3 py-2 disabled:opacity-50"
            >
              {publishing === "INSTAGRAM" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Post now to Instagram
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
