import { NextRequest, NextResponse } from "next/server";
import { getLinkedinConfig, isLinkedinConfigured } from "@/lib/env";
import { verifyLinkedinOAuthState, LINKEDIN_OAUTH_SCOPES } from "@/lib/linkedin/oauth-state";
import { exchangeCodeForToken, listOrganizations } from "@/lib/linkedin/client";
import { encryptSecret } from "@/lib/crypto/kms-encryption";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { appUrl, redirectUri } = getLinkedinConfig();
  const fail = (reason: string) =>
    NextResponse.redirect(`${appUrl}/social-hub?linkedin_error=${encodeURIComponent(reason)}`);

  try {
    if (!isLinkedinConfigured()) return fail("linkedin_not_configured");

    const code = req.nextUrl.searchParams.get("code");
    const state = verifyLinkedinOAuthState(req.nextUrl.searchParams.get("state"));
    if (!code || !state) return fail("invalid_state");

    const tokenRes = await exchangeCodeForToken(code, redirectUri);
    const accessToken = tokenRes.access_token;
    const expiresAt = tokenRes.expires_in
      ? new Date(Date.now() + tokenRes.expires_in * 1000).toISOString()
      : null;

    let externalId = `li_${state.userId.slice(0, 8)}`;
    let displayName = "LinkedIn Account";

    try {
      const orgs = await listOrganizations(accessToken);
      if (orgs.length > 0) {
        externalId = orgs[0].id;
        displayName = orgs[0].name || "LinkedIn Organization";
      }
    } catch {
      // Fallback to member profile if organization scope is unavailable
      const meRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => null);
      if (meRes?.ok) {
        const me = await meRes.json().catch(() => ({}));
        if (me?.sub) externalId = String(me.sub);
        if (me?.name) displayName = String(me.name);
      }
    }

    const supabaseAdmin = createAdminClient();
    const { error } = await supabaseAdmin.from("social_accounts").upsert(
      {
        workspace_id: state.workspaceId,
        provider: "LINKEDIN",
        platform: "LINKEDIN",
        external_account_id: externalId,
        page_id: externalId,
        page_name: displayName,
        access_token_encrypted: encryptSecret(accessToken),
        token_expires_at: expiresAt,
        scopes: [...LINKEDIN_OAUTH_SCOPES],
        status: "CONNECTED",
        metadata: { connected_by: state.userId, via: "oauth" },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id,provider,platform,external_account_id" }
    );

    if (error) throw new Error(error.message);

    await writeAuditLog({
      workspaceId: state.workspaceId,
      actorId: state.userId,
      action: "LINKEDIN_ACCOUNT_CONNECTED",
      entityType: "SocialAccount",
      entityId: externalId,
      metadata: { displayName },
    }).catch(() => undefined);

    return NextResponse.redirect(`${appUrl}/social-hub?linkedin_connected=${encodeURIComponent(displayName)}`);
  } catch (err: any) {
    console.error("[LINKEDIN_CALLBACK_ERROR]", err);
    return fail("callback_failed");
  }
}
