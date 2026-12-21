/**
 * Edge-compatible Session Verification Module
 * Complies with Next.js Edge Runtime specifications:
 * Uses standard Web Crypto API (crypto.subtle) with zero Node.js native dependencies.
 */

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  organizationId: string;
  workspaceId: string;
  role: "OWNER" | "ADMIN" | "MANAGER" | "CREATOR" | "ANALYST" | "VIEWER";
  mfaVerified?: boolean;
  issuedAt: number;
  expiresAt: number;
}

export const SESSION_COOKIE_NAME = "omnibrand_session";
const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  (process.env.NODE_ENV !== "production"
    ? "omnibrand_secure_auth_secret_enterprise_2026"
    : "");

/**
 * Converts a base64url string to Uint8Array safely in any runtime (Edge/Node/Browser).
 */
function base64UrlToUint8Array(str: string): Uint8Array {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verifies HMAC-SHA256 signed session token strictly inside the Edge Runtime.
 */
export async function verifySessionTokenEdge(token: string): Promise<SessionPayload | null> {
  if (!AUTH_SECRET || !token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, signatureB64] = parts;
  if (!payloadB64 || !signatureB64) return null;

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(AUTH_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signatureBytes = base64UrlToUint8Array(signatureB64);
    const dataBytes = encoder.encode(payloadB64);

    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes as unknown as BufferSource,
      dataBytes as unknown as BufferSource
    );

    if (!isValid) {
      return null;
    }

    const payloadBytes = base64UrlToUint8Array(payloadB64);
    const jsonString = new TextDecoder().decode(payloadBytes);
    const payload: SessionPayload = JSON.parse(jsonString);

    const now = Math.floor(Date.now() / 1000);
    if (payload.expiresAt && payload.expiresAt < now) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
