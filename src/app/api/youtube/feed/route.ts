import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto/kms-encryption";
import { listMyYoutubeVideos, refreshYoutubeAccessToken } from "@/lib/youtube/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const context = await resolveRequestContext(req);
    const supabaseAdmin = createAdminClient();
    const { data: acc } = await supabaseAdmin
      .from("social_accounts")
      .select("access_token_encrypted, page_name")
      .eq("workspace_id", context.workspaceId)
      .eq("provider", "YOUTUBE")
      .eq("status", "CONNECTED")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!acc) return NextResponse.json({ success: true, videos: [] });

    const token = decryptSecret(acc.access_token_encrypted).plaintext;
    let accessToken = token;
    try {
      const refreshed = await refreshYoutubeAccessToken(token);
      accessToken = refreshed.accessToken;
    } catch {
      // Token may already be an access token if refresh_token was not returned
    }

    const videos = await listMyYoutubeVideos(accessToken, 10);
    return NextResponse.json({ success: true, videos });
  } catch (err: any) {
    return NextResponse.json({ success: true, videos: [], error: err?.message });
  }
}
