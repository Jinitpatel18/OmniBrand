import { NextRequest, NextResponse } from "next/server";
import { getMetaConfig, isMetaConfigured } from "@/lib/env";
import { verifyMetaOAuthState, META_OAUTH_SCOPES } from "@/lib/meta/oauth-state";
import {
  exchangeCodeForToken,
  exchangeForLongLivedToken,
  graphFetch,
  listUserPages,
  MetaApiError,
} from "@/lib/meta/graph-client";
import { encryptSecret } from "@/lib/crypto/kms-encryption";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/meta/callback?code&state  (public — protected by signed state)
 *
 * Flow: verify state -> exchange code -> long-lived user token (~60d)
 * -> list Pages (each Page has its own non-expiring Page token)
 * -> upsert rows:
 *   FACEBOOK row per Page:  token = Page access token, page_id = Page id
 *   INSTAGRAM row per linked IG account: token = long-lived USER token
 * Tokens are stored AES-256-GCM encrypted (KMS keyring), never plaintext.
 */
export async function GET(req: NextRequest) {
  const { appUrl } = getMetaConfig();
  const fail = (reason: string) =>
    NextResponse.redirect(`${appUrl}/social-hub?meta_error=${encodeURIComponent(reason)}`);

  try {
    if (!isMetaConfigured()) return fail("meta_not_configured");

    const code = req.nextUrl.searchParams.get("code");
    const state = verifyMetaOAuthState(req.nextUrl.searchParams.get("state"));
    if (!code || !state) return fail("invalid_state");

    const { redirectUri } = getMetaConfig();
    const shortLived = await exchangeCodeForToken(code, redirectUri);
    const longLived = await exchangeForLongLivedToken(shortLived.accessToken);
    const userToken = longLived.accessToken;
    const userTokenExpiry = longLived.expiresIn
      ? new Date(Date.now() + longLived.expiresIn * 1000)
      : null;

    let pages = await listUserPages(userToken);
    if (pages.length === 0) {
      // Fallback for Facebook Login for Business: check debug_token granular_scopes
      // for explicitly granted Page target_ids when /me/accounts returns empty.
      try {
        const { appId, appSecret } = getMetaConfig();
        const dbg = await graphFetch<{ data?: { granular_scopes?: Array<{ scope: string; target_ids?: string[] }> } }>(
          `/debug_token?input_token=${encodeURIComponent(userToken)}`,
          { accessToken: `${appId}|${appSecret}` }
        );
        const pageIds = new Set<string>();
        for (const gs of dbg.data?.granular_scopes || []) {
          if (gs.scope.startsWith("pages_") && Array.isArray(gs.target_ids)) {
            gs.target_ids.forEach((id) => pageIds.add(id));
          }
        }
        for (const pid of Array.from(pageIds)) {
          try {
            const p = await graphFetch<any>(
              `/${pid}?fields=id,name,access_token,instagram_business_account{id,username}`,
              { accessToken: userToken }
            );
            if (p?.id && p?.access_token) pages.push(p);
          } catch {
            /* skip inaccessible page */
          }
        }
        if (pages.length === 0) {
          console.warn("[META_CALLBACK_NO_PAGES] debug_token granular_scopes:", JSON.stringify(dbg.data?.granular_scopes || []));
        }
      } catch (dbgErr: any) {
        console.warn("[META_CALLBACK_NO_PAGES] debug_token failed:", dbgErr?.message);
      }
    }
    if (pages.length === 0) {
      try {
        const perms = await graphFetch<{ data?: any[] }>(`/me/permissions`, { accessToken: userToken });
        console.warn("[META_CALLBACK_NO_PAGES] granted permissions:", JSON.stringify(perms.data || []));
      } catch {
        /* ignore */
      }
      return fail("no_facebook_pages_found");
    }

    const connected: string[] = [];
    const nowIso = new Date().toISOString();
    const supabaseAdmin = createAdminClient();

    for (const page of pages) {
      // FACEBOOK row (one per managed Page)
      const { error: fbErr } = await supabaseAdmin
        .from("social_accounts")
        .upsert(
          {
            workspace_id: state.workspaceId,
            provider: "META",
            platform: "FACEBOOK",
            external_account_id: page.id,
            page_id: page.id,
            page_name: page.name,
            access_token_encrypted: encryptSecret(page.access_token),
            token_expires_at: null,
            scopes: [...META_OAUTH_SCOPES],
            status: "CONNECTED",
            metadata: { connected_by: state.userId, via: "oauth" },
            updated_at: nowIso,
          },
          { onConflict: "workspace_id,provider,platform,external_account_id" }
        );
      if (fbErr) throw new Error(`Failed saving Facebook Page: ${fbErr.message}`);
      connected.push(`facebook:${page.name}`);

      // INSTAGRAM row(s) linked to this Page (Creator/Business accounts)
      const igAccounts = [
        ...(page.instagram_business_account ? [page.instagram_business_account] : []),
        ...(page.instagram_accounts?.data ?? []),
      ];
      for (const ig of igAccounts) {
        const { error: igErr } = await supabaseAdmin
          .from("social_accounts")
          .upsert(
            {
              workspace_id: state.workspaceId,
              provider: "META",
              platform: "INSTAGRAM",
              external_account_id: ig.id,
              page_id: page.id,
              page_name: page.name,
              username: ig.username ?? null,
              access_token_encrypted: encryptSecret(userToken),
              token_expires_at: userTokenExpiry ? userTokenExpiry.toISOString() : null,
              scopes: [...META_OAUTH_SCOPES],
              status: "CONNECTED",
              metadata: { connected_by: state.userId, via: "oauth", page: page.name },
              updated_at: nowIso,
            },
            { onConflict: "workspace_id,provider,platform,external_account_id" }
          );
        if (igErr) throw new Error(`Failed saving Instagram account: ${igErr.message}`);
        connected.push(`instagram:@${ig.username ?? ig.id}`);
      }
    }

    await writeAuditLog({
      workspaceId: state.workspaceId,
      actorId: state.userId,
      action: "META_ACCOUNTS_CONNECTED",
      entityType: "SocialAccount",
      entityId: state.workspaceId,
      metadata: { connected },
    }).catch(() => undefined);

    return NextResponse.redirect(
      `${appUrl}/social-hub?meta_connected=${encodeURIComponent(connected.join(","))}`
    );
  } catch (error) {
    if (error instanceof MetaApiError) {
      console.error("[META_CALLBACK_ERROR]", error.code, error.message);
      return fail(`meta_api_error_${error.code ?? "unknown"}`);
    }
    console.error("[META_CALLBACK_ERROR]", error);
    return fail("callback_failed");
  }
}
