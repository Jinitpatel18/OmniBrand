import { getLinkedinConfig } from "@/lib/env";

/**
 * Direct LinkedIn API client (Organization Pages + Member Posts).
 * Docs: https://learn.microsoft.com/en-us/linkedin/marketing/integrations/community-management/shares/social-actions-api
 */

export class LinkedinApiError extends Error {
  code?: string;
  constructor(message: string, opts?: { code?: string }) {
    super(message);
    this.name = "LinkedinApiError";
    this.code = opts?.code;
  }
}

function linkedinBase(): string {
  return `https://api.linkedin.com/v2`;
}

async function linkedinFetch<T = any>(
  path: string,
  options: { method?: string; accessToken?: string; body?: Record<string, unknown> } = {}
): Promise<T> {
  const { clientId, clientSecret } = getLinkedinConfig();
  const url = new URL(`${linkedinBase()}${path.startsWith("/") ? path : `/${path}`}`);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: string | undefined;

  if (options.method && options.method.toUpperCase() !== "GET") {
    if (options.accessToken) headers["Authorization"] = `Bearer ${options.accessToken}`;
    body = JSON.stringify(options.body ?? {});
  } else if (options.accessToken) {
    url.searchParams.set("oauth2_access_token", options.accessToken);
  }

  const res = await fetch(url.toString(), { method: options.method ?? "GET", headers, body });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    const e = data?.error ?? {};
    throw new LinkedinApiError(e.message || `LinkedIn API error (HTTP ${res.status})`, {
      code: e.code,
    });
  }
  void clientId; void clientSecret;
  return data as T;
}

interface ShortLivedTokenResult {
  access_token: string;
  expires_in: number;
}

/** Step 1 of OAuth: authorization code -> short-lived user token (~1h). */
export async function exchangeCodeForToken(code: string, redirectUri: string): Promise<ShortLivedTokenResult> {
  const { clientId, clientSecret } = getLinkedinConfig();
  const data = await linkedinFetch<ShortLivedTokenResult>("/oauth/v2/accessToken", {
    method: "POST",
    body: { grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret },
  });
  return data;
}

/** Step 2: short-lived -> long-lived user token (~60 days). */
export async function exchangeForLongLivedToken(shortLivedToken: string): Promise<ShortLivedTokenResult> {
  const { clientId, clientSecret } = getLinkedinConfig();
  const data = await linkedinFetch<ShortLivedTokenResult>("/oauth/v2/accessToken", {
    method: "POST",
    body: { grant_type: "refresh_token", refresh_token: shortLivedToken, client_id: clientId, client_secret: clientSecret },
  });
  return data;
}

/** Refresh a long-lived user token before it expires (call when < 30 days left). */
export async function refreshLongLivedToken(longLivedToken: string): Promise<ShortLivedTokenResult> {
  return exchangeForLongLivedToken(longLivedToken);
}

interface LinkedinOrganization {
  id: string;
  name: string;
}

/** List organizations the user is admin of. */
export async function listOrganizations(accessToken: string): Promise<LinkedinOrganization[]> {
  const data = await linkedinFetch<{ elements: LinkedinOrganization[] }>("/organizationAcls?q=role&projection=(elements*(organization~))", {
    accessToken,
  });
  return data.elements;
}

interface LinkedinPostResult {
  urn: string;
}

/** Publish a post to a LinkedIn organization page. */
export async function publishToOrganization(args: {
  organizationId: string;
  accessToken: string;
  text: string;
  mediaUrls?: string[];
}): Promise<LinkedinPostResult> {
  const { organizationId, accessToken, text, mediaUrls } = args;
  const shareContent: Record<string, unknown> = {
    shareCommentary: { text },
    shareMediaCategory: "NONE",
  };

  if (mediaUrls && mediaUrls.length > 0) {
    shareContent.media = mediaUrls.map((url) => ({
      status: "READY",
      description: { text: "" },
      media: url,
      title: { text: "" },
    }));
  }

  const body: Record<string, unknown> = {
    author: `urn:li:organization:${organizationId}`,
    lifecycleState: "PUBLISHED",
    specificContent: { "com.linkedin.ugc.ShareContent": shareContent },
  };

  const data = await linkedinFetch<LinkedinPostResult>("/ugcPosts", {
    method: "POST",
    accessToken,
    body,
  });
  return data;
}
