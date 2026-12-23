import crypto from "crypto";

/**
 * Server-side SMS OTP service backed by SMSCloudHub HTTP/HTTPS API
 * (per API_REFERENCE_BOOK_SMSCLOUDHUB.pdf):
 *   https://smscloudhub.breelink.com:1443/cgi-bin/sendsms
 *     ?username=<USERNAME>&password=<PASSWORD>&from=<SENDERID>&to=<RECEIVERID>&text=<SMSTEXTBODY>
 *
 * Security properties:
 * - Credentials (SMSCLOUDHUB_USERNAME, SMSCLOUDHUB_PASSWORD, SMSCLOUDHUB_SENDER_ID)
 *   live strictly on the server and are never exposed to the browser.
 * - OTPs are generated with crypto.randomInt (6 digits) and hashed via HMAC-SHA256.
 * - Challenge tokens are HMAC-signed with AUTH_SECRET, expire in 5 minutes, and
 *   nonces are marked consumed on successful verification to prevent replay.
 */

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const usedOtpNonces = new Map<string, number>();

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("CRITICAL SECURITY ERROR: AUTH_SECRET is required in production.");
    }
    return "dev_only_otp_fallback_secret_2026";
  }
  return secret;
}

export function normalizePhoneNumber(raw: string): string | null {
  const trimmed = raw.trim().replace(/[\s\-().]/g, "");
  if (!trimmed) return null;
  const digits = trimmed.startsWith("+") ? trimmed.slice(1) : trimmed;
  if (!/^\d{10,15}$/.test(digits)) return null;
  // Default 10-digit Indian mobile numbers to +91 if no country code provided
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  return `+${digits}`;
}

export function phoneToSyntheticEmail(e164Phone: string): string {
  const digits = e164Phone.replace(/[^\d]/g, "");
  return `phone_${digits}@phone.omnibrand.local`;
}

export function isSmsCloudHubConfigured(): boolean {
  return Boolean(
    process.env.SMSCLOUDHUB_USERNAME &&
      process.env.SMSCLOUDHUB_PASSWORD &&
      process.env.SMSCLOUDHUB_SENDER_ID
  );
}

interface OtpChallengePayload {
  phone: string;
  otpHash: string;
  nonce: string;
  mode: "SIGN_UP" | "SIGN_IN";
  name?: string;
  companyName?: string;
  exp: number;
}

function hashOtp(phone: string, otp: string, nonce: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${phone}:${otp}:${nonce}`)
    .digest("hex");
}

function signPayload(encoded: string): string {
  return crypto.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
}

export function createOtpChallenge(args: {
  phone: string;
  mode: "SIGN_UP" | "SIGN_IN";
  name?: string;
  companyName?: string;
}): { otp: string; challengeToken: string; expiresInSeconds: number } {
  const otp = String(crypto.randomInt(100000, 1000000));
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload: OtpChallengePayload = {
    phone: args.phone,
    otpHash: hashOtp(args.phone, otp, nonce),
    nonce,
    mode: args.mode,
    name: args.name?.trim() || undefined,
    companyName: args.companyName?.trim() || undefined,
    exp: Date.now() + OTP_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded);
  return {
    otp,
    challengeToken: `${encoded}.${sig}`,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
  };
}

export function verifyOtpChallenge(args: {
  challengeToken: string;
  otp: string;
}):
  | { ok: true; payload: Omit<OtpChallengePayload, "otpHash"> }
  | { ok: false; error: string } {
  const parts = args.challengeToken.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Invalid OTP challenge token." };
  }
  const [encoded, sig] = parts;
  const expectedSig = signPayload(encoded);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false, error: "Invalid or tampered OTP challenge." };
  }

  let payload: OtpChallengePayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as OtpChallengePayload;
  } catch {
    return { ok: false, error: "Malformed OTP challenge payload." };
  }

  if (!payload.exp || Date.now() > payload.exp) {
    return { ok: false, error: "OTP has expired. Please request a new code." };
  }

  // Cleanup expired nonces opportunistically
  for (const [k, exp] of Array.from(usedOtpNonces.entries())) {
    if (Date.now() > exp) usedOtpNonces.delete(k);
  }
  if (usedOtpNonces.has(payload.nonce)) {
    return { ok: false, error: "This OTP has already been used. Please request a new code." };
  }

  const candidateHash = hashOtp(payload.phone, args.otp.trim(), payload.nonce);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(payload.otpHash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: "Incorrect OTP code. Please check and try again." };
  }

  usedOtpNonces.set(payload.nonce, payload.exp);
  const { otpHash: _omit, ...safePayload } = payload;
  return { ok: true, payload: safePayload };
}

export async function sendOtpViaSmsCloudHub(args: {
  phone: string;
  otp: string;
}): Promise<{ delivered: boolean; devMode?: boolean; providerResponse?: string; error?: string }> {
  const template =
    process.env.SMSCLOUDHUB_OTP_TEMPLATE ||
    "Your OmniBrand verification OTP is {{otp}}. Valid for 5 minutes.";
  const text = template.replace(/\{\{otp\}\}/gi, args.otp);

  if (!isSmsCloudHubConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[DEV_SMS_OTP] To=${args.phone} OTP=${args.otp}`);
      return { delivered: true, devMode: true, providerResponse: "DEV_LOG_ONLY" };
    }
    return {
      delivered: false,
      error: "SMS OTP gateway is not configured (SMSCLOUDHUB_USERNAME / SMSCLOUDHUB_PASSWORD / SMSCLOUDHUB_SENDER_ID missing).",
    };
  }

  const baseUrl = (process.env.SMSCLOUDHUB_BASE_URL || "https://smscloudhub.breelink.com:1443").replace(/\/$/, "");
  const receiverDigits = args.phone.replace(/^\+/, "");
  const url = new URL(`${baseUrl}/cgi-bin/sendsms`);
  url.searchParams.set("username", process.env.SMSCLOUDHUB_USERNAME!);
  url.searchParams.set("password", process.env.SMSCLOUDHUB_PASSWORD!);
  url.searchParams.set("from", process.env.SMSCLOUDHUB_SENDER_ID!);
  url.searchParams.set("to", receiverDigits);
  url.searchParams.set("text", text);

  const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
  const bodyText = await res.text().catch(() => "");
  if (!res.ok) {
    return {
      delivered: false,
      error: `SMSCloudHub HTTP ${res.status}: ${bodyText.slice(0, 200) || "Gateway error"}`,
    };
  }

  return { delivered: true, providerResponse: bodyText.slice(0, 200) };
}
