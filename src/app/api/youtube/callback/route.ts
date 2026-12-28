import { NextRequest, NextResponse } from "next/server";
import {
  exchangeYoutubeCode,
  getMyYoutubeChannel,
  getYoutubeConfig,
  isYoutubeConfigured,
  verifyYoutubeOAuthState,
  YOUTUBE_OAUTH_SCOPES,
} from "@/lib/youtube/client";
import { encryptSecret } from "@/lib/crypto/kms-encryption";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { appUrl, redirectUri } = getYoutubeConfig();
  const fail = (reason: string) =>
    NextResponse.redirect(`${appUrl}/social-hub?youtube_error=${encodeURIComponent(reason)}`);

  try {
    if (!isYoutubeConfigured()) return fail("youtube_not_configured");

    const code = req.nextUrl.searchParams.get("code");
    const state = verifyYoutubeOAuthState(req.nextUrl.searchParams.get("state"));
    if (!code || !state) return fail("invalid_state");

    const tokenRes = await exchangeYoutubeCode(code, redirectUri);
    const channel = await getMyYoutubeChannel(tokenRes.accessToken);
    const tokenToStore = tokenRes.refreshToken || tokenRes.accessToken;

    const supabaseAdmin = createAdminClient();
    const { error } = await supabaseAdmin.from("social_accounts").upsert(
      {
        workspace_id: state.workspaceId,
        provider: "YOUTUBE",
        platform: "YOUTUBE",
        external_account_id: channel.channelId,
        page_id: channel.channelId,
        page_name: channel.title,
        username: channel.title,
        access_token_encrypted: encryptSecret(tokenToStore),
        token_expires_at: null,
        scopes: [...YOUTUBE_OAUTH_SCOPES],
        status: "CONNECTED",
        metadata: { connected_by: state.userId, via: "oauth", has_refresh_token: Boolean(tokenRes.refreshToken) },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id,provider,platform,external_account_id" }
    );

    if (error) throw new Error(error.message);

    await writeAuditLog({
      workspaceId: state.workspaceId,
      actorId: state.userId,
      action: "YOUTUBE_CHANNEL_CONNECTED",
      entityType: "SocialAccount",
      entityId: channel.channelId,
      metadata: { title: channel.title },
    }).catch(() => undefined);

    return NextResponse.redirect(`${appUrl}/social-hub?youtube_connected=${encodeURIComponent(channel.title)}`);
  } catch (err: any) {
    console.error("[YOUTUBE_CALLBACK_ERROR]", err);
    return fail("callback_failed");
  }
}
