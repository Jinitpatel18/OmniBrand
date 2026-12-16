import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { setSessionCookie } from "@/lib/auth/session";
import { resolveOrProvisionTenant, TenantProvisioningError } from "@/lib/auth/tenant-resolution";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * P0 fix (2026-12-16): password authentication ONLY — the previous
 * admin magic-link fallback ran on "invalid login" errors, i.e. a
 * wrong password could still end up signed in. Removed entirely.
 * Tenant (org/workspace/role) now comes from the `memberships` table
 * via resolveOrProvisionTenant; if that fails, NO session is issued.
 * The unauthenticated local mock fallback is development-only.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    if (isSupabaseConfiguredServer()) {
      const supabase = createServerSupabaseClient();
      const adminClient = createAdminClient();

      const signInRes = await supabase.auth.signInWithPassword({ email, password });

      if (signInRes.error || !signInRes.data?.user) {
        const msg = signInRes.error?.message?.toLowerCase() || "";
        if (msg.includes("not confirmed") || msg.includes("confirm")) {
          return NextResponse.json(
            { error: "Please confirm your email address first, then sign in." },
            { status: 403 },
          );
        }
        if (msg.includes("disabled")) {
          return NextResponse.json(
            { error: "Email sign-in is currently disabled. Contact support." },
            { status: 503 },
          );
        }
        // Generic message — never reveal whether the email exists.
        return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
      }

      const user = signInRes.data.user;
      const userName = user.user_metadata?.name || email.split("@")[0];
      const orgName = user.user_metadata?.companyName || `${userName} Holdings`;

      let tenant;
      try {
        tenant = await resolveOrProvisionTenant(adminClient, user, { name: userName, companyName: orgName });
      } catch (err) {
        // Fail closed: no session cookie for a user with no resolvable tenant.
        console.error("[SIGNIN_TENANT_RESOLUTION_FAILED]", err);
        await supabase.auth.signOut().catch(() => undefined);
        return NextResponse.json(
          { error: "Your workspace could not be prepared. Please contact support." },
          { status: 500 },
        );
      }
      if (!tenant) {
        return NextResponse.json(
          { error: "Your workspace could not be prepared. Please contact support." },
          { status: 500 },
        );
      }

      await setSessionCookie({
        userId: user.id,
        email: user.email || email,
        name: userName,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        role: tenant.role,
      });

      await writeAuditLog({
        workspaceId: tenant.workspaceId,
        organizationId: tenant.organizationId,
        actorId: user.id,
        action: "USER_LOGIN_SUPABASE",
        entityType: "User",
        entityId: user.id,
        metadata: { email, provider: "supabase" },
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return NextResponse.json({
        success: true,
        supabaseConnected: true,
        user: {
          id: user.id,
          email: user.email,
          name: userName,
          companyName: orgName,
          organizationId: tenant.organizationId,
          workspaceId: tenant.workspaceId,
          role: tenant.role,
        },
        session: signInRes.data.session,
        message: "Signed in successfully via Supabase.",
      });
    }

    // Local dev fallback — NEVER in production (fail closed instead).
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Authentication is not configured on the server." },
        { status: 503 },
      );
    }

    const mockUserId = `usr-${Date.now().toString().slice(-6)}`;
    const mockOrgId = `org-${Date.now().toString().slice(-6)}`;
    const mockWsId = `ws-${Date.now().toString().slice(-6)}`;
    const userName = email.split("@")[0];

    await setSessionCookie({
      userId: mockUserId,
      email,
      name: userName,
      organizationId: mockOrgId,
      workspaceId: mockWsId,
      role: "OWNER",
    });

    await writeAuditLog({
      workspaceId: mockWsId,
      organizationId: mockOrgId,
      actorId: mockUserId,
      action: "USER_LOGIN_LOCAL",
      entityType: "User",
      entityId: mockUserId,
      metadata: { email, mode: "local_dev" },
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return NextResponse.json({
      success: true,
      supabaseConnected: false,
      user: {
        id: mockUserId,
        email,
        name: userName,
        companyName: `${userName} Holdings`,
        role: "OWNER",
      },
      message: "Signed in locally (development mode).",
    });
  } catch (error: unknown) {
    if (error instanceof TenantProvisioningError) {
      return NextResponse.json({ error: "Your workspace could not be prepared. Please contact support." }, { status: 500 });
    }
    const message = error instanceof Error ? error.message : "Failed to sign in.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
