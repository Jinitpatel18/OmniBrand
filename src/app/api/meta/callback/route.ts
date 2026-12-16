import { NextRequest, NextResponse } from "next/server";
import { getMetaConfig, isMetaConfigured } from "@/lib/env";
import { verifyMetaOAuthState, META_OAUTH_SCOPES } from "@/lib/meta/oauth-state";
import {
  exchangeCodeForToken,
  exchangeForLongLivedToken,
  listUserPages,
  MetaApiError,
} from "@/lib/meta/graph-client";
import { encryptSecret } from "@/lib/crypto/kms-encryption";
import { prisma } from "@/lib/db/prisma-tenant";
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

    const pages = await listUserPages(userToken);
    if (pages.length === 0) {
      return fail("no_facebook_pages_found");
    }

    const connected: string[] = [];
    const now = new Date();

    for (const page of pages) {
      // FACEBOOK row (one per managed Page)
      await prisma.socialAccount.upsert({
        where: {
          workspace_id_provider_platform_external_account_id: {
            workspace_id: state.workspaceId,
            provider: "META",
            platform: "FACEBOOK",
            external_account_id: page.id,
          },
        },
        create: {
          workspace_id: state.workspaceId,
          provider: "META",
          platform: "FACEBOOK",
          external_account_id: page.id,
          page_id: page.id,
          page_name: page.name,
          access_token_encrypted: encryptSecret(page.access_token),
          token_expires_at: null, // Page tokens do not expire (unless app password changes etc.)
          scopes: [...META_OAUTH_SCOPES],
          status: "CONNECTED",
          metadata: { connected_by: state.userId, via: "oauth" },
          created_at: now,
          updated_at: now,
        },
        update: {
          page_name: page.name,
          access_token_encrypted: encryptSecret(page.access_token),
          status: "CONNECTED",
          scopes: [...META_OAUTH_SCOPES],
          updated_at: now,
        },
      });
      connected.push(`facebook:${page.name}`);

      // INSTAGRAM row(s) linked to this Page (Creator/Business accounts)
      const igAccounts = page.instagram_accounts?.data ?? [];
      for (const ig of igAccounts) {
        await prisma.socialAccount.upsert({
          where: {
            workspace_id_provider_platform_external_account_id: {
              workspace_id: state.workspaceId,
              provider: "META",
              platform: "INSTAGRAM",
              external_account_id: ig.id,
            },
          },
          create: {
            workspace_id: state.workspaceId,
            provider: "META",
            platform: "INSTAGRAM",
            external_account_id: ig.id,
            page_id: page.id,
            page_name: page.name,
            username: ig.username ?? null,
            access_token_encrypted: encryptSecret(userToken),
            token_expires_at: userTokenExpiry,
            scopes: [...META_OAUTH_SCOPES],
            status: "CONNECTED",
            metadata: { connected_by: state.userId, via: "oauth", page: page.name },
            created_at: now,
            updated_at: now,
          },
          update: {
            username: ig.username ?? null,
            page_id: page.id,
            access_token_encrypted: encryptSecret(userToken),
            token_expires_at: userTokenExpiry,
            status: "CONNECTED",
            updated_at: now,
          },
        });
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
