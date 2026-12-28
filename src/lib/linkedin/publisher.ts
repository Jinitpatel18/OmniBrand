import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/crypto/kms-encryption";
import {
  exchangeCodeForToken,
  exchangeForLongLivedToken,
  refreshLongLivedToken,
  listOrganizations,
  publishToOrganization,
  LinkedinApiError,
} from "@/lib/linkedin/client";
import { isLinkedinConfigured } from "@/lib/env";

export interface LinkedinPublishOutcome {
  success: boolean;
  postId?: string;
  errorCode?: string;
  errorMessage?: string;
}

const LINKEDIN_TOKEN_CODES = new Set(["INVALID_CREDENTIALS", "EXPIRED_TOKEN"]);

export async function publishViaLinkedin(args: {
  workspaceId: string;
  text: string;
  mediaUrls?: string[];
}): Promise<LinkedinPublishOutcome> {
  if (!isLinkedinConfigured()) {
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: "Direct LinkedIn publishing is not configured (LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET missing). See docs/linkedin-setup-guide.md.",
    };
  }

  const supabaseAdmin = createAdminClient();
  const { data: account, error: accErr } = await supabaseAdmin
    .from("social_accounts")
    .select("*")
    .eq("workspace_id", args.workspaceId)
    .eq("provider", "LINKEDIN")
    .eq("status", "CONNECTED")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (accErr || !account) {
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: "No connected LinkedIn account for this workspace. Connect it via /api/linkedin/connect.",
    };
  }

  let accessToken: string;
  try {
    accessToken = decryptSecret(account.access_token_encrypted).plaintext;
  } catch {
    return { success: false, errorCode: "ERR_AUTH_EXPIRED", errorMessage: "Stored LinkedIn token could not be decrypted (KMS key changed?). Reconnect the account." };
  }

  // Refresh long-lived tokens when < 30 days from expiry
  const expiresAt = account.token_expires_at ? new Date(account.token_expires_at).getTime() : null;
  if (expiresAt && expiresAt - Date.now() < 30 * 24 * 3600 * 1000) {
    try {
      const refreshed = await refreshLongLivedToken(accessToken);
      accessToken = refreshed.access_token;
      await supabaseAdmin
        .from("social_accounts")
        .update({
          access_token_encrypted: encryptSecret(refreshed.access_token),
          token_expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", account.id);
    } catch {
      // Refresh failure is not fatal yet if the token still has days left
    }
  }

  try {
    const organizations = await listOrganizations(accessToken);
    if (organizations.length === 0) {
      return {
        success: false,
        errorCode: "ERR_NO_ORGANIZATION",
        errorMessage: "No LinkedIn organization pages found for this account. Check permissions in LinkedIn admin settings.",
      };
    }

    const result = await publishToOrganization({
      organizationId: organizations[0].id, // Use first org for now
      accessToken,
      text: args.text,
      mediaUrls: args.mediaUrls,
    });
    return { success: true, postId: result.urn };
  } catch (err) {
    const linkedinErr = err instanceof LinkedinApiError ? err : null;
    if (linkedinErr?.code && LINKEDIN_TOKEN_CODES.has(linkedinErr.code)) {
      await supabaseAdmin
        .from("social_accounts")
        .update({ status: "EXPIRED", updated_at: new Date().toISOString() })
        .eq("id", account.id)
        .then(() => undefined, () => undefined);
    }
    return {
      success: false,
      errorCode: linkedinErr?.code === "RATE_LIMITED" ? "ERR_RATE_LIMITED" : "ERR_NETWORK_TIMEOUT",
      errorMessage: linkedinErr ? `LinkedIn API error ${linkedinErr.code ?? ""}: ${linkedinErr.message}` : err instanceof Error ? err.message : "LinkedIn publish failed",
    };
  }
}
