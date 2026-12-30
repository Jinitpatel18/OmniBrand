import { getMetaConfig } from "@/lib/env";

/**
 * Direct Meta Graph API client (Facebook Pages + Instagram).
 * Docs: https://developers.facebook.com/docs/graph-api
 *
 * Instagram publishing is a 2-step container flow:
 *   POST /{ig-user-id}/media            -> creation_id
 *   GET  /{creation_id}?fields=status_code   (poll until FINISHED)
 *   POST /{ig-user-id}/media_publish    -> published media id
 * Facebook Page publishing:
 *   POST /{page-id}/feed                (text/link post)
 *   POST /{page-id}/photos  (first photo, caption attached) when media present
 */

export class MetaApiError extends Error {
  code?: number;
  subcode?: number;
  fbtraceId?: string;
  constructor(message: string, opts?: { code?: number; subcode?: number; fbtraceId?: string }) {
    super(message);
    this.name = "MetaApiError";
    this.code = opts?.code;
    this.subcode = opts?.subcode;
    this.fbtraceId = opts?.fbtraceId;
  }
}

function graphBase(): string {
  return `https://graph.facebook.com/${getMetaConfig().graphVersion}`;
}

export async function graphFetch<T = any>(
  path: string,
  options: { method?: string; accessToken?: string; body?: Record<string, unknown> } = {}
): Promise<T> {
  const { appId, appSecret } = getMetaConfig();
  const url = new URL(`${graphBase()}${path.startsWith("/") ? path : `/${path}`}`);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: string | undefined;

  if (options.method && options.method.toUpperCase() !== "GET") {
    // Access tokens are sent in the Authorization header, never in URLs/logs.
    if (options.accessToken) headers["Authorization"] = `Bearer ${options.accessToken}`;
    body = JSON.stringify(options.body ?? {});
  } else if (options.accessToken) {
    url.searchParams.set("access_token", options.accessToken);
  }

  const res = await fetch(url.toString(), {
    method: options.method ?? "GET",
    headers,
    body,
    cache: "no-store",
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    const e = data?.error ?? {};
    throw new MetaApiError(e.message || `Meta Graph API error (HTTP ${res.status})`, {
      code: e.code,
      subcode: e.error_subcode,
      fbtraceId: e.fbtrace_id,
    });
  }
  void appId; void appSecret;
  return data as T;
}

export interface ShortLivedTokenResult {
  accessToken: string;
  tokenType?: string;
  expiresIn?: number;
}

/** Step 1 of OAuth: authorization code -> short-lived user token (~1h). */
export async function exchangeCodeForToken(code: string, redirectUri: string): Promise<ShortLivedTokenResult> {
  const { appId, appSecret } = getMetaConfig();
  const data = await graphFetch<any>("/oauth/access_token", {
    method: "POST",
    body: { client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code },
  });
  return {
    accessToken: data.access_token || data.accessToken,
    tokenType: data.token_type || data.tokenType,
    expiresIn: data.expires_in ?? data.expiresIn,
  };
}

/** Step 2: short-lived -> long-lived user token (~60 days). Same grant as refresh. */
export async function exchangeForLongLivedToken(shortLivedToken: string): Promise<ShortLivedTokenResult> {
  return refreshLongLivedToken(shortLivedToken);
}

/** Refresh a long-lived user token before it expires (call when <7 days left). */
export async function refreshLongLivedToken(longLivedToken: string): Promise<ShortLivedTokenResult> {
  const { appId, appSecret } = getMetaConfig();
  const url = new URL(`${graphBase()}/oauth/access_token`);
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("client_secret", appSecret);
  url.searchParams.set("fb_exchange_token", longLivedToken);
  const res = await fetch(url.toString());
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    throw new MetaApiError(data?.error?.message || `Token refresh failed (HTTP ${res.status})`, {
      code: data?.error?.code,
      fbtraceId: data?.error?.fbtrace_id,
    });
  }
  return {
    accessToken: data.access_token || data.accessToken,
    tokenType: data.token_type || data.tokenType,
    expiresIn: data.expires_in ?? data.expiresIn,
  };
}

export interface MetaPage {
  id: string;
  name: string;
  access_token: string;
  instagram_business_account?: { id: string; username?: string };
  instagram_accounts?: { data?: Array<{ id: string; username?: string }> };
}

export async function listUserPages(userAccessToken: string): Promise<MetaPage[]> {
  const data = await graphFetch<{ data?: MetaPage[] }>(
    `/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100`,
    { accessToken: userAccessToken }
  );
  return data.data ?? [];
}

export interface MetaUserInfo {
  id: string;
  name?: string;
}

export async function getUserInfo(userAccessToken: string): Promise<MetaUserInfo> {
  return graphFetch<MetaUserInfo>(`/me?fields=id,name`, { accessToken: userAccessToken });
}

/** Revoke all app permissions for a user token (best-effort on disconnect). */
export async function revokeUserToken(userAccessToken: string): Promise<boolean> {
  try {
    await graphFetch(`/me/permissions`, { method: "DELETE", accessToken: userAccessToken });
    return true;
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FacebookPublishResult {
  postId: string;
  externalUrl: string;
}

export async function publishToFacebookPage(args: {
  pageId: string;
  pageAccessToken: string;
  message: string;
  mediaUrls?: string[];
  linkUrl?: string;
}): Promise<FacebookPublishResult> {
  const { pageId, pageAccessToken, message, mediaUrls, linkUrl } = args;

  if (mediaUrls && mediaUrls.length === 1) {
    // Single photo post: publish directly to /{pageId}/photos with caption
    const photo = await graphFetch<{ id: string; post_id?: string }>(`/${pageId}/photos`, {
      method: "POST",
      accessToken: pageAccessToken,
      body: { url: mediaUrls[0], caption: message, published: true },
    });
    const finalId = photo.post_id || photo.id;
    return { postId: finalId, externalUrl: `https://www.facebook.com/${finalId}` };
  }

  if (mediaUrls && mediaUrls.length > 1) {
    // Multi-photo post: upload each unpublished photo then attach to /{pageId}/feed
    const attached: Array<{ media_fbid: string }> = [];
    for (const url of mediaUrls) {
      const photo = await graphFetch<{ id: string }>(`/${pageId}/photos`, {
        method: "POST",
        accessToken: pageAccessToken,
        body: { url, published: false },
      });
      attached.push({ media_fbid: photo.id });
    }
    const feed = await graphFetch<{ id: string }>(`/${pageId}/feed`, {
      method: "POST",
      accessToken: pageAccessToken,
      body: { message, attached_media: attached },
    });
    return { postId: feed.id, externalUrl: `https://www.facebook.com/${feed.id}` };
  }

  const feed = await graphFetch<{ id: string }>(`/${pageId}/feed`, {
    method: "POST",
    accessToken: pageAccessToken,
    body: { message, ...(linkUrl ? { link: linkUrl } : {}) },
  });
  return { postId: feed.id, externalUrl: `https://www.facebook.com/${feed.id}` };
}

export interface InstagramPublishResult {
  postId: string;
  permalink?: string;
}

const INSTAGRAM_MAX_CAPTION_LENGTH = 2000;
const INSTAGRAM_MAX_HASHTAGS = 30;

/**
 * Instagram Graph API enforces a strict 2,200-character limit and max 30 hashtags
 * on captions (error 36004). Trim cleanly (surrogate-pair safe) to 2,000 chars
 * while preserving up to 30 trailing hashtags.
 */
function clampInstagramCaption(raw: string, maxLen = INSTAGRAM_MAX_CAPTION_LENGTH): string {
  let text = (raw || "").trim();

  // Enforce max 30 hashtags
  let hashCount = 0;
  text = text.replace(/#[A-Za-z0-9_]+/g, (tag) => {
    hashCount += 1;
    return hashCount <= INSTAGRAM_MAX_HASHTAGS ? tag : "";
  }).replace(/[ \t]{2,}/g, " ").trim();

  const chars = Array.from(text);
  if (chars.length <= maxLen) return text;

  const tagBlockIdx = text.lastIndexOf("\n\n#");
  if (tagBlockIdx > 0) {
    const bodyChars = Array.from(text.slice(0, tagBlockIdx).trim());
    const tags = text.slice(tagBlockIdx).trim();
    const tagChars = Array.from(tags);
    const reserve = tagChars.length + 5; // "\n\n" + "..."
    if (reserve < maxLen - 50) {
      const allowedBodyLen = maxLen - reserve;
      const trimmedBody = bodyChars.slice(0, allowedBodyLen).join("").trimEnd();
      return `${trimmedBody}...\n\n${tags}`;
    }
  }

  return `${chars.slice(0, maxLen - 3).join("").trimEnd()}...`;
}

export async function publishToInstagram(args: {
  igUserId: string;
  accessToken: string;
  caption: string;
  mediaUrls?: string[];
  isVideo?: boolean;
}): Promise<InstagramPublishResult> {
  const { igUserId, accessToken, caption, mediaUrls } = args;
  const safeCaption = clampInstagramCaption(caption);
  const imageUrl = mediaUrls?.find((u) => /\.(png|jpe?g|webp)(\?.*)?$/i.test(u)) || mediaUrls?.[0];
  if (!imageUrl) {
    throw new MetaApiError("Instagram publishing requires a publicly reachable image URL (mediaUrls).");
  }

  // Step 1: create media container
  const container = await graphFetch<{ id: string }>(`/${igUserId}/media`, {
    method: "POST",
    accessToken,
    body: { image_url: imageUrl, caption: safeCaption },
  });

  // Step 2: poll processing status (images are usually instant)
  for (let attempt = 0; attempt < 12; attempt++) {
    const status = await graphFetch<{ status_code?: string }>(
      `/${container.id}?fields=status_code`,
      { accessToken }
    );
    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR") {
      throw new MetaApiError(`Instagram media processing failed for container ${container.id}`);
    }
    await sleep(1500);
  }

  // Step 3: publish the container
  const published = await graphFetch<{ id: string }>(`/${igUserId}/media_publish`, {
    method: "POST",
    accessToken,
    body: { creation_id: container.id },
  });

  let permalink: string | undefined;
  try {
    const media = await graphFetch<{ permalink?: string }>(`/${published.id}?fields=permalink`, { accessToken });
    permalink = media.permalink;
  } catch {
    /* permalink is best-effort */
  }
  return { postId: published.id, permalink };
}

/** Verify an X-Hub-Signature-256 webhook payload against the App Secret. */
export function verifyMetaWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const { appSecret } = getMetaConfig();
  if (!appSecret || !signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  // crypto import kept local to avoid edge-runtime issues in this module graph
  const crypto = require("crypto") as typeof import("crypto");
  const expected = crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const received = signatureHeader.slice("sha256=".length);
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}
