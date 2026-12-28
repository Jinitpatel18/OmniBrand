import crypto from "crypto";

export const YOUTUBE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
] as const;

export function getYoutubeConfig() {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri: process.env.YOUTUBE_REDIRECT_URI || `${appUrl}/api/youtube/callback`,
    appUrl,
  };
}

export function isYoutubeConfigured(): boolean {
  const { clientId, clientSecret } = getYoutubeConfig();
  return Boolean(clientId && clientSecret);
}

export interface YoutubeOAuthState {
  workspaceId: string;
  userId: string;
  organizationId: string;
  nonce: string;
  iat: number;
}

function signingSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("[OmniBrand] AUTH_SECRET is required for YouTube OAuth state");
  return secret;
}

export function createYoutubeOAuthState(payload: Omit<YoutubeOAuthState, "nonce" | "iat">): string {
  const full: YoutubeOAuthState = {
    ...payload,
    nonce: crypto.randomBytes(12).toString("hex"),
    iat: Math.floor(Date.now() / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  return `${encoded}.${sig}`;
}

export function verifyYoutubeOAuthState(state: string | null): YoutubeOAuthState | null {
  if (!state) return null;
  const [encoded, sig] = state.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as YoutubeOAuthState;
    const age = Math.floor(Date.now() / 1000) - parsed.iat;
    if (!parsed.iat || age < 0 || age > 600) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function exchangeYoutubeCode(code: string, redirectUri: string) {
  const { clientId, clientSecret } = getYoutubeConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || data?.error || `YouTube OAuth token exchange failed (HTTP ${res.status})`);
  }
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
    expiresIn: Number(data.expires_in || 3600),
  };
}

export async function refreshYoutubeAccessToken(refreshToken: string) {
  const { clientId, clientSecret } = getYoutubeConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || data?.error || `YouTube token refresh failed (HTTP ${res.status})`);
  }
  return {
    accessToken: String(data.access_token),
    expiresIn: Number(data.expires_in || 3600),
  };
}

export async function getMyYoutubeChannel(accessToken: string) {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails&mine=true",
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
  );
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(data?.items) || data.items.length === 0) {
    throw new Error(data?.error?.message || "No YouTube channel found on this Google account.");
  }
  const ch = data.items[0];
  return {
    channelId: String(ch.id),
    title: String(ch.snippet?.title || "YouTube Channel"),
    uploadsPlaylistId: ch.contentDetails?.relatedPlaylists?.uploads as string | undefined,
  };
}

export async function uploadYoutubeVideo(args: {
  accessToken: string;
  videoBuffer: Buffer;
  mimeType: string;
  title: string;
  description: string;
  privacyStatus?: "public" | "unlisted" | "private";
  isShort?: boolean;
}) {
  const finalTitle = args.isShort && !args.title.toLowerCase().includes("#shorts")
    ? `${args.title.slice(0, 88)} #Shorts`
    : args.title.slice(0, 100);
  const finalDesc = args.isShort && !args.description.toLowerCase().includes("#shorts")
    ? `${args.description}\n\n#Shorts`
    : args.description;

  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(args.videoBuffer.byteLength),
        "X-Upload-Content-Type": args.mimeType || "video/mp4",
      },
      body: JSON.stringify({
        snippet: {
          title: finalTitle,
          description: finalDesc,
          categoryId: "22",
        },
        status: {
          privacyStatus: args.privacyStatus || "private",
          selfDeclaredMadeForKids: false,
        },
      }),
    }
  );

  if (!initRes.ok) {
    const errBody = await initRes.text().catch(() => "");
    throw new Error(`YouTube resumable upload init failed (HTTP ${initRes.status}): ${errBody.slice(0, 200)}`);
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) throw new Error("YouTube upload did not return a resumable Location URL.");

  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Length": String(args.videoBuffer.byteLength),
      "Content-Type": args.mimeType || "video/mp4",
    },
    body: new Uint8Array(args.videoBuffer),
  });

  const uploaded: any = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok || !uploaded?.id) {
    throw new Error(uploaded?.error?.message || `YouTube video binary upload failed (HTTP ${uploadRes.status})`);
  }

  const videoId = String(uploaded.id);
  return {
    videoId,
    url: args.isShort ? `https://www.youtube.com/shorts/${videoId}` : `https://youtu.be/${videoId}`,
  };
}

export async function listMyYoutubeVideos(accessToken: string, maxResults = 10) {
  const ch = await getMyYoutubeChannel(accessToken);
  if (!ch.uploadsPlaylistId) return [];

  const plRes = await fetch(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(
      ch.uploadsPlaylistId
    )}&maxResults=${maxResults}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
  );
  const plData: any = await plRes.json().catch(() => ({}));
  const videoIds: string[] = (plData?.items || [])
    .map((i: any) => i?.contentDetails?.videoId)
    .filter(Boolean);
  if (videoIds.length === 0) return [];

  const vRes = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(videoIds.join(","))}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
  );
  const vData: any = await vRes.json().catch(() => ({}));
  return (vData?.items || []).map((v: any) => ({
    id: String(v.id),
    channelTitle: ch.title,
    title: String(v.snippet?.title || "YouTube Video"),
    description: String(v.snippet?.description || ""),
    thumbnailUrl: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || "",
    publishedAt: String(v.snippet?.publishedAt || new Date().toISOString()),
    url: `https://youtu.be/${v.id}`,
    views: Number(v.statistics?.viewCount || 0),
    likes: Number(v.statistics?.likeCount || 0),
    comments: Number(v.statistics?.commentCount || 0),
  }));
}
