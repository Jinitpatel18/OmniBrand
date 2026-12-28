import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto/kms-encryption";
import { isYoutubeConfigured, refreshYoutubeAccessToken, uploadYoutubeVideo } from "@/lib/youtube/client";

export interface YoutubePublishOutcome {
  success: boolean;
  postId?: string;
  externalUrl?: string;
  errorCode?: string;
  errorMessage?: string;
}

export async function publishViaYoutube(args: {
  workspaceId: string;
  caption: string;
  title?: string;
  mediaUrls?: string[];
  isShort?: boolean;
}): Promise<YoutubePublishOutcome> {
  if (!isYoutubeConfigured()) {
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: "YouTube integration is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET missing).",
    };
  }

  const videoUrl = args.mediaUrls?.find((u) => /^https?:\/\//i.test(u));
  if (!videoUrl) {
    return {
      success: false,
      errorCode: "ERR_MEDIA_DIMENSIONS_INVALID",
      errorMessage: "YouTube publishing requires a publicly reachable video URL (MP4/WebM) in mediaUrls.",
    };
  }

  const supabaseAdmin = createAdminClient();
  const { data: account, error: accErr } = await supabaseAdmin
    .from("social_accounts")
    .select("*")
    .eq("workspace_id", args.workspaceId)
    .eq("provider", "YOUTUBE")
    .eq("status", "CONNECTED")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (accErr || !account) {
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: "No connected YouTube channel for this workspace. Connect it via /api/youtube/connect.",
    };
  }

  let refreshToken = "";
  try {
    refreshToken = decryptSecret(account.access_token_encrypted).plaintext;
  } catch {
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: "Stored YouTube token could not be decrypted. Reconnect your YouTube channel.",
    };
  }

  try {
    const refreshed = await refreshYoutubeAccessToken(refreshToken);

    const mediaRes = await fetch(videoUrl);
    if (!mediaRes.ok) {
      throw new Error(`Failed to download video from ${videoUrl} (HTTP ${mediaRes.status})`);
    }
    const videoBuffer = Buffer.from(await mediaRes.arrayBuffer());
    const mimeType = mediaRes.headers.get("content-type") || "video/mp4";

    const firstLine = (args.title || args.caption.split("\n")[0] || "OmniBrand Short").trim();
    const res = await uploadYoutubeVideo({
      accessToken: refreshed.accessToken,
      videoBuffer,
      mimeType,
      title: firstLine,
      description: args.caption,
      isShort: args.isShort ?? true,
      privacyStatus: "private",
    });

    return {
      success: true,
      postId: res.videoId,
      externalUrl: res.url,
    };
  } catch (err: any) {
    return {
      success: false,
      errorCode: "ERR_NETWORK_TIMEOUT",
      errorMessage: err?.message || "YouTube upload failed",
    };
  }
}
