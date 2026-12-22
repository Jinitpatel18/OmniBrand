import crypto from "crypto";

/**
 * OAuth `state` parameter: base64url(JSON payload) + "." + HMAC hex.
 * Protects the Meta callback against CSRF / login-confusion: the callback
 * only trusts a state it minted for that workspace+user within 10 minutes.
 */

export interface MetaOAuthState {
  workspaceId: string;
  userId: string;
  organizationId: string;
  platform: "FACEBOOK" | "INSTAGRAM" | "BOTH";
  nonce: string;
  iat: number;
}

function signingSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("[OmniBrand] AUTH_SECRET is required to sign Meta OAuth state");
  }
  return secret;
}

export function createMetaOAuthState(payload: Omit<MetaOAuthState, "nonce" | "iat">): string {
  const full: MetaOAuthState = {
    ...payload,
    nonce: crypto.randomBytes(12).toString("hex"),
    iat: Math.floor(Date.now() / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  return `${encoded}.${sig}`;
}

export function verifyMetaOAuthState(state: string | null): MetaOAuthState | null {
  if (!state) return null;
  const [encoded, sig] = state.split(".");
  if (!encoded || !sig) return null;

  const expected = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as MetaOAuthState;
    const ageSeconds = Math.floor(Date.now() / 1000) - parsed.iat;
    if (!parsed.iat || ageSeconds < 0 || ageSeconds > 600) return null; // 10-minute window
    return parsed;
  } catch {
    return null;
  }
}

export const META_OAUTH_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_read_user_content",
  "pages_manage_posts",
  "read_insights",
  "instagram_basic",
  "instagram_content_publish",
] as const;
