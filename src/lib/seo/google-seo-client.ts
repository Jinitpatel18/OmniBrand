import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/crypto/kms-encryption";

export const GOOGLE_SEO_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
] as const;

export function getGoogleSeoConfig(originOverride?: string) {
  const appUrl = (
    originOverride ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri: process.env.GOOGLE_SEO_REDIRECT_URI || `${appUrl}/api/seo/google/callback`,
    appUrl,
  };
}

export function isGoogleSeoConfigured(): boolean {
  const { clientId, clientSecret } = getGoogleSeoConfig();
  return Boolean(clientId && clientSecret);
}

export interface GoogleSeoOAuthState {
  workspaceId: string;
  userId: string;
  organizationId: string;
  nonce: string;
  iat: number;
}

function signingSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("[OmniBrand] AUTH_SECRET is required for Google SEO OAuth state");
  return secret;
}

export function createGoogleSeoOAuthState(
  payload: Omit<GoogleSeoOAuthState, "nonce" | "iat">
): string {
  const full: GoogleSeoOAuthState = {
    ...payload,
    nonce: crypto.randomBytes(12).toString("hex"),
    iat: Math.floor(Date.now() / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  return `${encoded}.${sig}`;
}

export function verifyGoogleSeoOAuthState(state: string | null): GoogleSeoOAuthState | null {
  if (!state) return null;
  const [encoded, sig] = state.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as GoogleSeoOAuthState;
    const age = Math.floor(Date.now() / 1000) - parsed.iat;
    if (!parsed.iat || age < 0 || age > 600) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function exchangeGoogleSeoCode(code: string, redirectUri: string) {
  const { clientId, clientSecret } = getGoogleSeoConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(
      data?.error_description ||
        data?.error ||
        `Google SEO OAuth token exchange failed (HTTP ${res.status})`
    );
  }
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
    expiresIn: Number(data.expires_in || 3600),
  };
}

export async function refreshGoogleSeoAccessToken(refreshToken: string) {
  const { clientId, clientSecret } = getGoogleSeoConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || data?.error || "Failed to refresh Google SEO token");
  }
  return {
    accessToken: String(data.access_token),
    expiresIn: Number(data.expires_in || 3600),
  };
}

export class GoogleSeoApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GoogleSeoApiError";
    this.status = status;
  }
}

export class GoogleSeoReauthError extends Error {
  readonly code = "GOOGLE_REAUTH_REQUIRED";
  readonly statusCode = 401;
  constructor(message = "Google Search Console / GA4 authorization expired. Please reconnect your Google account.") {
    super(message);
    this.name = "GoogleSeoReauthError";
  }
}

/**
 * Resolves a valid Google SEO access token for the workspace, automatically
 * refreshing it via the encrypted refresh_token when near/past expiry.
 * Never returns an expired/dead token if refresh fails — marks the account
 * DISCONNECTED and returns null so the UI prompts the user to reconnect.
 */
async function markGoogleSeoDisconnected(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  account: any,
  reason: string
) {
  try {
    await supabaseAdmin
      .from("social_accounts")
      .update({
        status: "DISCONNECTED",
        metadata: {
          ...(account?.metadata || {}),
          last_auth_error: reason,
          disconnected_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id);
  } catch (err: any) {
    console.error("[GOOGLE_SEO_DISCONNECT_UPDATE_ERROR]", err?.message || err);
  }
}

async function refreshAndPersistGoogleSeoToken(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  account: any
): Promise<string> {
  const encRefresh = account?.metadata?.refreshTokenEncrypted as string | undefined;
  if (!encRefresh) {
    const reason = "Missing refresh_token — Google account must be reconnected.";
    await markGoogleSeoDisconnected(supabaseAdmin, account, reason);
    throw new GoogleSeoReauthError(reason);
  }

  let refreshPlain = "";
  try {
    refreshPlain = decryptSecret(encRefresh).plaintext;
  } catch (err: any) {
    const reason = `Failed to decrypt Google refresh_token: ${err?.message || "decryption error"}`;
    console.error("[GOOGLE_SEO_DECRYPT_REFRESH_ERROR]", reason);
    await markGoogleSeoDisconnected(supabaseAdmin, account, reason);
    throw new GoogleSeoReauthError(reason);
  }

  try {
    const refreshed = await refreshGoogleSeoAccessToken(refreshPlain);
    await supabaseAdmin
      .from("social_accounts")
      .update({
        access_token_encrypted: encryptSecret(refreshed.accessToken),
        token_expires_at: new Date(Date.now() + refreshed.expiresIn * 1000).toISOString(),
        status: "CONNECTED",
        metadata: {
          ...(account?.metadata || {}),
          last_auth_error: null,
          last_refreshed_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id);
    return refreshed.accessToken;
  } catch (err: any) {
    const reason = `Google OAuth token refresh failed: ${err?.message || "invalid_grant"}`;
    console.error("[GOOGLE_SEO_REFRESH_ERROR]", reason);
    await markGoogleSeoDisconnected(supabaseAdmin, account, reason);
    throw new GoogleSeoReauthError(reason);
  }
}

async function resolveGoogleSeoAccountAndToken(
  workspaceId: string,
  userId?: string
): Promise<{
  account: any;
  accessToken: string;
} | null> {
  const supabaseAdmin = createAdminClient();
  let { data: account, error: wsErr } = await supabaseAdmin
    .from("social_accounts")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("provider", "GOOGLE_SEO")
    .eq("platform", "GOOGLE_SEO")
    .eq("status", "CONNECTED")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (wsErr) {
    console.error("[GOOGLE_SEO_WORKSPACE_QUERY_ERROR]", wsErr.message);
  }

  if (!account && userId) {
    const byUser = await supabaseAdmin
      .from("social_accounts")
      .select("*")
      .eq("provider", "GOOGLE_SEO")
      .eq("platform", "GOOGLE_SEO")
      .eq("external_account_id", userId)
      .eq("status", "CONNECTED")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (byUser.error) {
      console.error("[GOOGLE_SEO_USER_QUERY_ERROR]", byUser.error.message);
    }
    account = byUser.data;
  }

  if (!account) return null;

  let accessToken = "";
  try {
    accessToken = decryptSecret(account.access_token_encrypted).plaintext;
  } catch (err: any) {
    console.error("[GOOGLE_SEO_DECRYPT_ACCESS_ERROR]", err?.message || err);
    const refreshed = await refreshAndPersistGoogleSeoToken(supabaseAdmin, account);
    return { account, accessToken: refreshed };
  }

  const expiresAt = account.token_expires_at ? new Date(account.token_expires_at).getTime() : 0;
  const isNearOrPastExpiry = Boolean(expiresAt && expiresAt - Date.now() < 5 * 60 * 1000);

  if (isNearOrPastExpiry) {
    const refreshed = await refreshAndPersistGoogleSeoToken(supabaseAdmin, account);
    return { account, accessToken: refreshed };
  }

  return { account, accessToken };
}

export async function getValidGoogleSeoToken(
  workspaceId: string,
  userId?: string
): Promise<{
  accountId: string;
  accessToken: string;
  errorReason?: string;
} | null> {
  try {
    const resolved = await resolveGoogleSeoAccountAndToken(workspaceId, userId);
    if (!resolved) return null;
    return { accountId: resolved.account.id, accessToken: resolved.accessToken };
  } catch {
    return null;
  }
}

/**
 * Executes a Google Search Console / GA4 call with automatic single-retry
 * token refresh on HTTP 401. Marks the account DISCONNECTED and throws
 * GoogleSeoReauthError if credentials remain invalid.
 */
export async function withGoogleSeoAccessToken<T>(
  workspaceId: string,
  userId: string | undefined,
  fn: (accessToken: string) => Promise<T>
): Promise<{ ok: true; data: T } | { ok: false; needsReconnect: boolean; reason: string }> {
  const resolved = await resolveGoogleSeoAccountAndToken(workspaceId, userId);
  if (!resolved) {
    return {
      ok: false,
      needsReconnect: true,
      reason: `No active GOOGLE_SEO account found for workspace ${workspaceId}. Please click Connect Google Search Console & GA4.`,
    };
  }

  try {
    const data = await fn(resolved.accessToken);
    return { ok: true, data };
  } catch (err: any) {
    if (err instanceof GoogleSeoApiError && err.status === 401) {
      console.warn("[GOOGLE_SEO_401_RETRY]", err.message);
      const supabaseAdmin = createAdminClient();
      const freshAccessToken = await refreshAndPersistGoogleSeoToken(
        supabaseAdmin,
        resolved.account
      );
      try {
        const retryData = await fn(freshAccessToken);
        return { ok: true, data: retryData };
      } catch (retryErr: any) {
        if (retryErr instanceof GoogleSeoApiError && retryErr.status === 401) {
          await markGoogleSeoDisconnected(supabaseAdmin, resolved.account, retryErr.message);
          throw new GoogleSeoReauthError(
            `Google rejected the refreshed token (401): ${retryErr.message}`
          );
        }
        throw retryErr;
      }
    }
    throw err;
  }
}

export async function listGscSites(accessToken: string): Promise<Array<{ siteUrl: string; permissionLevel: string }>> {
  const res = await fetch("https://www.googleapis.com/webmasters/v3/sites", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new GoogleSeoApiError(
      data?.error?.message || `GSC sites fetch failed (HTTP ${res.status})`,
      res.status
    );
  }
  return (data?.siteEntry || []).map((s: any) => ({
    siteUrl: String(s.siteUrl || ""),
    permissionLevel: String(s.permissionLevel || "siteRestrictedUser"),
  }));
}

export async function fetchGscPerformance(args: {
  accessToken: string;
  siteUrl: string;
  days?: number;
}) {
  const days = args.days ?? 90;
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400_000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
    args.siteUrl
  )}/searchAnalytics/query`;

  const queryGsc = async (dimensions: string[], rowLimit: number) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate: fmt(start),
        endDate: fmt(end),
        dimensions,
        rowLimit,
      }),
      cache: "no-store",
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new GoogleSeoApiError(
        data?.error?.message || `GSC query failed (HTTP ${res.status})`,
        res.status
      );
    }
    return Array.isArray(data?.rows) ? data.rows : [];
  };

  const [dateRows, queryRows, pageRows] = await Promise.all([
    queryGsc(["date"], 90),
    queryGsc(["query"], 15),
    queryGsc(["page"], 15),
  ]);

  return {
    timeseries: dateRows.map((r: any) => ({
      date: r.keys?.[0] || "",
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
      position: Number((r.position || 0).toFixed(1)),
    })),
    topQueries: queryRows.map((r: any, idx: number) => ({
      id: `gsc-q-${idx}`,
      query: String(r.keys?.[0] || ""),
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
      position: Number((r.position || 0).toFixed(1)),
      previousPosition: Number((r.position || 0).toFixed(1)),
      movement: 0,
    })),
    topPages: pageRows.map((r: any, idx: number) => ({
      id: `gsc-p-${idx}`,
      url: String(r.keys?.[0] || ""),
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
      position: Number((r.position || 0).toFixed(1)),
      indexStatus: "INDEXED" as const,
    })),
  };
}

export async function listGa4Properties(
  accessToken: string
): Promise<Array<{ propertyId: string; displayName: string }>> {
  const res = await fetch("https://analyticsadmin.googleapis.com/v1beta/accountSummaries", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new GoogleSeoApiError(
      data?.error?.message || `GA4 properties fetch failed (HTTP ${res.status})`,
      res.status
    );
  }
  const list: Array<{ propertyId: string; displayName: string }> = [];
  for (const acc of data?.accountSummaries || []) {
    for (const p of acc?.propertySummaries || []) {
      if (p?.property) {
        list.push({
          propertyId: String(p.property), // e.g. "properties/123456789"
          displayName: String(p.displayName || p.property),
        });
      }
    }
  }
  return list;
}

export async function fetchGa4Report(args: {
  accessToken: string;
  propertyId: string;
  days?: number;
}) {
  const prop = args.propertyId.startsWith("properties/")
    ? args.propertyId
    : `properties/${args.propertyId}`;
  const days = args.days ?? 90;
  const endpoint = `https://analyticsdata.googleapis.com/v1beta/${prop}:runReport`;

  const runReport = async (body: Record<string, unknown>) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new GoogleSeoApiError(
        data?.error?.message || `GA4 report failed (HTTP ${res.status})`,
        res.status
      );
    }
    return data;
  };

  const dateRanges = [{ startDate: `${days}daysAgo`, endDate: "today" }];

  const [channelRes, pageRes] = await Promise.all([
    runReport({
      dateRanges,
      dimensions: [{ name: "sessionDefaultChannelGroup" }],
      metrics: [
        { name: "sessions" },
        { name: "engagementRate" },
        { name: "conversions" },
        { name: "totalRevenue" },
        { name: "bounceRate" },
      ],
      limit: 10,
    }),
    runReport({
      dateRanges,
      dimensions: [{ name: "landingPagePlusQueryString" }, { name: "pageTitle" }],
      metrics: [
        { name: "sessions" },
        { name: "averageSessionDuration" },
        { name: "bounceRate" },
        { name: "conversions" },
      ],
      limit: 10,
    }),
  ]);

  const channels = (channelRes?.rows || []).map((r: any, idx: number) => {
    const vals = r.metricValues || [];
    return {
      id: `ga4-c-${idx}`,
      channelGroup: String(r.dimensionValues?.[0]?.value || "Other"),
      sessions: Math.round(Number(vals[0]?.value || 0)),
      engagementRate: Number((Number(vals[1]?.value || 0) * 100).toFixed(1)),
      conversions: Math.round(Number(vals[2]?.value || 0)),
      revenue: Math.round(Number(vals[3]?.value || 0)),
      bounceRate: Number((Number(vals[4]?.value || 0) * 100).toFixed(1)),
    };
  });

  const landingPages = (pageRes?.rows || []).map((r: any, idx: number) => {
    const vals = r.metricValues || [];
    const avgSec = Math.round(Number(vals[1]?.value || 0));
    const mins = Math.floor(avgSec / 60);
    const secs = avgSec % 60;
    return {
      id: `ga4-lp-${idx}`,
      path: String(r.dimensionValues?.[0]?.value || "/"),
      title: String(r.dimensionValues?.[1]?.value || "Page"),
      sessions: Math.round(Number(vals[0]?.value || 0)),
      avgEngagementTime: `${mins}m ${secs}s`,
      bounceRate: Number((Number(vals[2]?.value || 0) * 100).toFixed(1)),
      conversions: Math.round(Number(vals[3]?.value || 0)),
    };
  });

  return { channels, landingPages };
}
