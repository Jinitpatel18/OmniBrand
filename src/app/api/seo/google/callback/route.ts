import { NextRequest, NextResponse } from "next/server";
import { encryptSecret } from "@/lib/crypto/kms-encryption";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  exchangeGoogleSeoCode,
  getGoogleSeoConfig,
  GOOGLE_SEO_OAUTH_SCOPES,
  isGoogleSeoConfigured,
  verifyGoogleSeoOAuthState,
} from "@/lib/seo/google-seo-client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/seo/google/callback?code&state (public — protected by signed state)
 */
export async function GET(req: NextRequest) {
  const { appUrl, redirectUri } = getGoogleSeoConfig(req.nextUrl.origin);
  const fail = (reason: string) =>
    NextResponse.redirect(`${appUrl}/seo-geo?google_seo_error=${encodeURIComponent(reason)}`);

  try {
    if (!isGoogleSeoConfigured()) return fail("google_seo_not_configured");

    const code = req.nextUrl.searchParams.get("code");
    const state = verifyGoogleSeoOAuthState(req.nextUrl.searchParams.get("state"));
    if (!code || !state) return fail("invalid_state");

    const tokens = await exchangeGoogleSeoCode(code, redirectUri);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + tokens.expiresIn * 1000).toISOString();

    const supabaseAdmin = createAdminClient();

    // Preserve any existing refresh token if Google omits refresh_token on reconnect
    const { data: existing } = await supabaseAdmin
      .from("social_accounts")
      .select("metadata")
      .eq("workspace_id", state.workspaceId)
      .eq("provider", "GOOGLE_SEO")
      .eq("platform", "GOOGLE_SEO")
      .eq("external_account_id", state.userId)
      .maybeSingle();

    const prevMetadata = (existing?.metadata as Record<string, unknown> | null) || {};
    const refreshTokenEncrypted = tokens.refreshToken
      ? encryptSecret(tokens.refreshToken)
      : (prevMetadata.refreshTokenEncrypted as string | undefined);

    const { error: upsertErr } = await supabaseAdmin
      .from("social_accounts")
      .upsert(
        {
          workspace_id: state.workspaceId,
          provider: "GOOGLE_SEO",
          platform: "GOOGLE_SEO",
          external_account_id: state.userId,
          page_name: "Google Search Console & GA4",
          access_token_encrypted: encryptSecret(tokens.accessToken),
          token_expires_at: expiresAt,
          scopes: [...GOOGLE_SEO_OAUTH_SCOPES],
          status: "CONNECTED",
          metadata: {
            ...prevMetadata,
            connected_by: state.userId,
            via: "oauth",
            last_auth_error: null,
            ...(refreshTokenEncrypted ? { refreshTokenEncrypted } : {}),
          },
          updated_at: nowIso,
        },
        { onConflict: "workspace_id,provider,platform,external_account_id" }
      );

    if (upsertErr) {
      throw new Error(`Failed saving Google SEO tokens: ${upsertErr.message}`);
    }

    await writeAuditLog({
      workspaceId: state.workspaceId,
      actorId: state.userId,
      action: "GOOGLE_SEO_CONNECTED",
      entityType: "SocialAccount",
      entityId: state.workspaceId,
      metadata: { scopes: [...GOOGLE_SEO_OAUTH_SCOPES] },
    }).catch(() => undefined);

    return NextResponse.redirect(`${appUrl}/seo-geo?google_seo_connected=1`);
  } catch (err: any) {
    console.error("[GOOGLE_SEO_CALLBACK_ERROR]", err?.message || err);
    return fail(err?.message || "callback_failed");
  }
}
