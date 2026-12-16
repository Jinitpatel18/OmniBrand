import { NextRequest, NextResponse } from "next/server";
import { googleOAuth } from "@/lib/auth/oauth";
import { setSessionCookie } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * P0 fix (2026-12-16): the mock fast-path previously triggered when
 * the CLIENT sent `isMockDev: true` — including in production,
 * granting an OWNER session with no credentials. The mock login is
 * now development-only; in production this endpoint always starts
 * the real Google OAuth flow (state cookie verified in callback).
 * Client-supplied workspaceId is honored only inside that dev path.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { email } = body as { email?: string };
    const isDev = process.env.NODE_ENV !== "production";

    // Fast-path developer / testing login — development ONLY.
    if (isDev) {
      const requestedWs = typeof body.workspaceId === "string" && body.workspaceId ? body.workspaceId : "ws-prod-01";
      const user = {
        userId: "usr-admin-01",
        email: email || "alex.chen@omnibrand.io",
        name: "Alex Chen",
        organizationId: "org-apex-holding",
        workspaceId: requestedWs,
        role: "OWNER" as const,
      };

      await setSessionCookie(user);
      await writeAuditLog({
        workspaceId: user.workspaceId,
        organizationId: user.organizationId,
        actorId: user.userId,
        action: "USER_LOGIN_SESSION_CREATED",
        entityType: "User",
        entityId: user.userId,
        metadata: { method: "SESSION_COOKIE", email: user.email, mode: "local_dev" },
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return NextResponse.json({
        success: true,
        user,
        message: "Session cookie established (httpOnly, secure, sameSite=lax)",
      });
    }

    // Production: initiate Google OAuth 2.0 flow.
    const { url, state } = googleOAuth.createAuthorizationUrl();
    const response = NextResponse.json({ success: true, redirectUrl: url });
    response.cookies.set("oauth_state", state, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 600,
    });
    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Login failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
