import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { setSessionCookie } from "@/lib/auth/session";
import { resolveOrProvisionTenant, TenantProvisioningError } from "@/lib/auth/tenant-resolution";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * P0 fixes (2026-12-16):
 * - Existing email → 409. The previous code looked the user up with
 *   listUsers() and RESET their password + overwrote user_metadata.
 *   That was an account-takeover path and a full-table scan.
 * - No listUsers() anywhere in this flow.
 * - Provisioning (org/workspace/membership/brand) is fail-closed:
 *   any insert error deletes the just-created auth user and returns
 *   500 — never a session cookie for a "ghost" user.
 * - Local mock fallback is development-only.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { name, email, password, companyName } = body;

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }
    if (String(password).length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters long." }, { status: 400 });
    }

    const orgName = companyName || `${name || "My Company"} Holdings`;
    const displayName = name || String(email).split("@")[0];

    if (isSupabaseConfiguredServer()) {
      const supabase = createServerSupabaseClient();
      const adminClient = createAdminClient();

      // 1. Create the auth user. Metadata is set fresh on a NEW user —
      //    never merged-over an existing account (no updateUserById here).
      const adminResult = await adminClient.auth.admin.createUser({
        email,
        password,
        user_metadata: { name: displayName, companyName: orgName },
        email_confirm: true,
      });

      if (adminResult.error || !adminResult.data?.user) {
        const msg = (adminResult.error?.message || "").toLowerCase();
        const code = (adminResult.error as { code?: string } | null)?.code || "";
        const alreadyRegistered =
          msg.includes("already") || msg.includes("registered") || msg.includes("exists") ||
          code === "email_exists" || code === "user_already_exists";
        if (alreadyRegistered) {
          return NextResponse.json(
            { error: "An account with this email already exists. Please sign in instead." },
            { status: 409 },
          );
        }
        return NextResponse.json(
          { error: adminResult.error?.message || "Failed to register account." },
          { status: 400 },
        );
      }

      const user = adminResult.data.user;

      // 2. Resolve (if DB trigger already created) or provision tenant — fail closed with cleanup.
      let tenant: Awaited<ReturnType<typeof resolveOrProvisionTenant>>;
      try {
        tenant = await resolveOrProvisionTenant(adminClient, user, {
          name: displayName,
          companyName: orgName,
          provisionIfMissing: true,
        });
        if (!tenant) {
          throw new TenantProvisioningError("Tenant provisioning returned null");
        }
      } catch (err: any) {
        console.error("[SIGNUP_PROVISION_FAILED]", err);
        // Roll back the just-created auth user so no ghost account remains.
        await adminClient.auth.admin.deleteUser(user.id).catch(() => undefined);
        return NextResponse.json(
          {
            error: "We couldn't finish setting up your workspace. Please try again.",
            ...(process.env.NODE_ENV !== "production" ? { detail: err?.message } : {}),
          },
          { status: 500 },
        );
      }

      // 3. Establish a Supabase session with the just-set password
      //    (standard password flow — no admin magic-link bypass).
      let session = null;
      try {
        const signInRes = await supabase.auth.signInWithPassword({ email, password });
        session = signInRes.data?.session ?? null;
      } catch (sessionErr) {
        console.warn("[SIGNUP_SESSION_WARN] password sign-in after signup failed; custom session cookie still issued:", sessionErr);
      }

      // 4. Custom app session cookie carries REAL tenant IDs from the DB.
      await setSessionCookie({
        userId: user.id,
        email: user.email || email,
        name: displayName,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        role: tenant.role,
      });

      await writeAuditLog({
        workspaceId: tenant.workspaceId,
        organizationId: tenant.organizationId,
        actorId: user.id,
        action: "USER_REGISTERED_SUPABASE",
        entityType: "User",
        entityId: user.id,
        metadata: { email, companyName: orgName, organizationId: tenant.organizationId, provider: "supabase" },
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return NextResponse.json({
        success: true,
        supabaseConnected: true,
        user: {
          id: user.id,
          email: user.email || email,
          name: displayName,
          companyName: orgName,
          organizationId: tenant.organizationId,
          workspaceId: tenant.workspaceId,
          role: tenant.role,
        },
        session,
        message: "Account registered and authenticated successfully.",
      });
    }

    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Authentication is not configured on the server." }, { status: 503 });
    }

    // Local dev fallback (development only).
    const mockUserId = `usr-${Date.now().toString().slice(-6)}`;
    const mockOrgId = `org-${Date.now().toString().slice(-6)}`;
    const mockWsId = `ws-${Date.now().toString().slice(-6)}`;

    await setSessionCookie({
      userId: mockUserId,
      email,
      name: displayName,
      organizationId: mockOrgId,
      workspaceId: mockWsId,
      role: "OWNER",
    });

    await writeAuditLog({
      workspaceId: mockWsId,
      organizationId: mockOrgId,
      actorId: mockUserId,
      action: "USER_REGISTERED_LOCAL",
      entityType: "User",
      entityId: mockUserId,
      metadata: { email, companyName: orgName, mode: "local_dev" },
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return NextResponse.json({
      success: true,
      supabaseConnected: false,
      user: { id: mockUserId, email, name: displayName, companyName: orgName, role: "OWNER" },
      message: "Account created and authenticated (development mode).",
    });
  } catch (error: unknown) {
    if (error instanceof TenantProvisioningError) {
      return NextResponse.json({ error: "We couldn't finish setting up your workspace. Please try again." }, { status: 500 });
    }
    const message = error instanceof Error ? error.message : "Failed to register account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
