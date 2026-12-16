import { NextRequest, NextResponse } from "next/server";
import { createMfaSetup } from "@/lib/auth/mfa";
import { getSession } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * P0 fix (2026-12-16): MFA setup previously defaulted to a demo user
 * ("alex.chen@omnibrand.io" / "usr-admin-01" / "ws-prod-01") when no
 * session existed — i.e. it worked for anonymous callers. It now
 * requires a real session and uses only that session's identity.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const setup = createMfaSetup(session.email);

    await writeAuditLog({
      workspaceId: session.workspaceId,
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "MFA_SETUP_INITIATED",
      entityType: "UserSecurity",
      entityId: session.userId,
      metadata: { recoveryCodesGenerated: setup.recoveryCodes.length },
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return NextResponse.json({
      success: true,
      secret: setup.secret,
      otpauthUri: setup.otpauthUri,
      recoveryCodes: setup.recoveryCodes,
      message: "Scan OTPAuth URI in Google Authenticator or 1Password, then verify with a 6-digit code.",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "MFA setup failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
