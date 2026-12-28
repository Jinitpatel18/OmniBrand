import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/crypto/kms-encryption";
import {
  publishToFacebookPage,
  publishToInstagram,
  refreshLongLivedToken,
  MetaApiError,
} from "@/lib/meta/graph-client";
import { isMetaConfigured } from "@/lib/env";

export interface MetaPublishOutcome {
  success: boolean;
  postId?: string;
  externalUrl?: string;
  errorCode?: string;
  errorMessage?: string;
}

const META_TOKEN_CODES = new Set([102, 190, 467]); // session/invalid/expired token family

/**
 * Publish one caption/media payload to the workspace's connected Meta
 * account for `platform` ("FACEBOOK" | "INSTAGRAM").
 *
 * Token storage: PAGE access tokens are encrypted rows in social_accounts.
 * For Instagram the row's access_token_encrypted holds the long-lived USER
 * token (IG Graph API uses the user token; page linking is metadata).
 * Long-lived tokens are refreshed when < 7 days from expiry and the
 * refreshed ciphertext is persisted.
 */
export async function publishViaMeta(args: {
  workspaceId: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  caption: string;
  mediaUrls?: string[];
  linkUrl?: string;
  socialAccountId?: string;
}): Promise<MetaPublishOutcome> {
  if (!isMetaConfigured()) {
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: "Direct Meta publishing is not configured (META_APP_ID / META_APP_SECRET missing). See docs/meta-setup-guide.md.",
    };
  }

  const supabaseAdmin = createAdminClient();
  let query = supabaseAdmin
    .from("social_accounts")
    .select("*")
    .eq("workspace_id", args.workspaceId)
    .eq("provider", "META")
    .eq("platform", args.platform)
    .eq("status", "CONNECTED");

  if (args.socialAccountId) {
    query = query.eq("id", args.socialAccountId);
  } else {
    query = query.order("updated_at", { ascending: false }).limit(1);
  }

  const { data: account, error: accErr } = await query.maybeSingle();

  if (accErr || !account) {
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: `No connected Meta ${args.platform} account for this workspace. Connect it via /api/meta/connect.`,
    };
  }

  let accessToken: string;
  try {
    accessToken = decryptSecret(account.access_token_encrypted).plaintext;
  } catch {
    return { success: false, errorCode: "ERR_AUTH_EXPIRED", errorMessage: "Stored Meta token could not be decrypted (KMS key changed?). Reconnect the account." };
  }

  // Refresh long-lived USER tokens (Instagram rows store the user token).
  const expiresAt = account.token_expires_at ? new Date(account.token_expires_at).getTime() : null;
  if (args.platform === "INSTAGRAM" && expiresAt && expiresAt - Date.now() < 7 * 24 * 3600 * 1000) {
    try {
      const refreshed = await refreshLongLivedToken(accessToken);
      accessToken = refreshed.accessToken;
      await supabaseAdmin
        .from("social_accounts")
        .update({
          access_token_encrypted: encryptSecret(refreshed.accessToken),
          token_expires_at: refreshed.expiresIn ? new Date(Date.now() + refreshed.expiresIn * 1000).toISOString() : expiresAt ? new Date(expiresAt).toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", account.id);
    } catch {
      // Refresh failure is not fatal yet if the token still has days left;
      // the publish call below will surface a hard auth error if truly dead.
    }
  }

  try {
    if (args.platform === "FACEBOOK") {
      const pageId = account.page_id || account.external_account_id;
      const result = await publishToFacebookPage({
        pageId,
        pageAccessToken: accessToken, // Facebook rows store the PAGE token
        message: args.caption,
        mediaUrls: args.mediaUrls,
        linkUrl: args.linkUrl,
      });
      return { success: true, postId: result.postId, externalUrl: result.externalUrl };
    }

    const result = await publishToInstagram({
      igUserId: account.external_account_id,
      accessToken,
      caption: args.caption,
      mediaUrls: args.mediaUrls,
    });
    return {
      success: true,
      postId: result.postId,
      externalUrl: result.permalink || `https://www.instagram.com/p/${result.postId}/`,
    };
  } catch (err) {
    const metaErr = err instanceof MetaApiError ? err : null;
    if (metaErr?.code && META_TOKEN_CODES.has(metaErr.code)) {
      await supabaseAdmin
        .from("social_accounts")
        .update({ status: "EXPIRED", updated_at: new Date().toISOString() })
        .eq("id", account.id)
        .then(() => undefined, () => undefined);
    }
    return {
      success: false,
      errorCode:
        metaErr?.code === 613
          ? "ERR_RATE_LIMITED"
          : metaErr?.code && (META_TOKEN_CODES.has(metaErr.code) || metaErr.code === 10 || metaErr.code === 200)
          ? "ERR_AUTH_EXPIRED"
          : "ERR_NETWORK_TIMEOUT",
      errorMessage: metaErr ? `Meta Graph API error ${metaErr.code ?? ""}: ${metaErr.message}` : err instanceof Error ? err.message : "Meta publish failed",
    };
  }
}
