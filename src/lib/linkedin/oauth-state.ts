import crypto from "crypto";

/**
 * LinkedIn OAuth `state` parameter: base64url(JSON payload) + "." + HMAC hex.
 * Protects the LinkedIn callback against CSRF / login-confusion: the callback
 * only trusts a state it minted for that workspace+user within 10 minutes.
 */

export interface LinkedinOAuthState {
  workspaceId: string;
  userId: string;
  organizationId: string;
  nonce: string;
  iat: number;
}

function signingSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("[OmniBrand] AUTH_SECRET is required to sign LinkedIn OAuth state");
  }
  return secret;
}

export function createLinkedinOAuthState(payload: Omit<LinkedinOAuthState, "nonce" | "iat">): string {
  const full: LinkedinOAuthState = {
    ...payload,
    nonce: crypto.randomBytes(12).toString("hex"),
    iat: Math.floor(Date.now() / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  return `${encoded}.${sig}`;
}

export function verifyLinkedinOAuthState(state: string | null): LinkedinOAuthState | null {
  if (!state) return null;
  const [encoded, sig] = state.split(".");
  if (!encoded || !sig) return null;

  const expected = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as LinkedinOAuthState;
    const ageSeconds = Math.floor(Date.now() / 1000) - parsed.iat;
    if (!parsed.iat || ageSeconds < 0 || ageSeconds > 600) return null; // 10-minute window
    return parsed;
  } catch {
    return null;
  }
}

export const LINKEDIN_OAUTH_SCOPES = [
  "r_liteprofile", // Read basic profile data
  "r_emailaddress", // Read email address
  "w_member_social", // Post as the member
  "rw_organization_admin", // Manage organization pages
] as const;
