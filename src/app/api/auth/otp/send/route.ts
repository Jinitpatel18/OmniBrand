import { NextRequest, NextResponse } from "next/server";
import {
  createOtpChallenge,
  normalizePhoneNumber,
  sendOtpViaSmsCloudHub,
} from "@/lib/auth/sms-otp";
import { checkRateLimit } from "@/lib/security/rate-limiter";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/auth/otp/send
 * Generates a cryptographically random 6-digit OTP, returns an HMAC-signed
 * challengeToken, and dispatches the OTP SMS via SMSCloudHub using server-side
 * credentials.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = typeof body?.phone === "string" ? body.phone : "";
    const mode = body?.mode === "SIGN_IN" ? "SIGN_IN" : "SIGN_UP";
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const companyName = typeof body?.companyName === "string" ? body.companyName.trim() : "";

    const phone = normalizePhoneNumber(rawPhone);
    if (!phone) {
      return NextResponse.json(
        { error: "Please enter a valid mobile number with country code (e.g. +919876543210)." },
        { status: 400 }
      );
    }

    if (mode === "SIGN_UP" && (!name || !companyName)) {
      return NextResponse.json(
        { error: "Full name and company name are required for Sign Up." },
        { status: 400 }
      );
    }

    const rate = checkRateLimit(`sms-otp:${phone}`, 3, 10 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many OTP requests for this number. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }

    const { otp, challengeToken, expiresInSeconds } = createOtpChallenge({
      phone,
      mode,
      name,
      companyName,
    });

    const smsResult = await sendOtpViaSmsCloudHub({ phone, otp });
    if (!smsResult.delivered) {
      return NextResponse.json(
        { error: smsResult.error || "Failed to send OTP SMS." },
        { status: 503 }
      );
    }

    await writeAuditLog({
      workspaceId: "00000000-0000-0000-0000-000000000000",
      actorId: phone,
      action: "AUTH_SMS_OTP_SENT",
      entityType: "User",
      entityId: phone,
      metadata: { mode, devMode: Boolean(smsResult.devMode) },
      ipAddress: req.headers.get("x-forwarded-for") || undefined,
    }).catch(() => undefined);

    return NextResponse.json({
      success: true,
      phone,
      challengeToken,
      expiresInSeconds,
      // Only exposed in non-production when SMSCLOUDHUB_* creds are unset for local testing
      ...(smsResult.devMode ? { devOtpHint: otp } : {}),
    });
  } catch (err: any) {
    console.error("[OTP_SEND_ERROR]", err);
    return NextResponse.json({ error: err?.message || "Failed to send OTP" }, { status: 500 });
  }
}
