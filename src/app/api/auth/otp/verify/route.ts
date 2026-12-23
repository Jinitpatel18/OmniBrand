import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { setSessionCookie } from "@/lib/auth/session";
import {
  resolveOrProvisionTenant,
  resolveTenantFromMemberships,
  TenantProvisioningError,
} from "@/lib/auth/tenant-resolution";
import { phoneToSyntheticEmail, verifyOtpChallenge } from "@/lib/auth/sms-otp";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/auth/otp/verify
 * Verifies the 6-digit SMS OTP against the HMAC-signed challengeToken,
 * creates/resolves the Supabase user & multi-tenant workspace, and sets the
 * encrypted HttpOnly session cookie.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const challengeToken = typeof body?.challengeToken === "string" ? body.challengeToken : "";
    const otp = typeof body?.otp === "string" ? body.otp : "";

    if (!challengeToken || !otp.trim()) {
      return NextResponse.json({ error: "OTP code and challenge token are required." }, { status: 400 });
    }

    const verification = verifyOtpChallenge({ challengeToken, otp });
    if (!verification.ok) {
      return NextResponse.json({ error: verification.error }, { status: 400 });
    }

    const { phone, mode, name, companyName } = verification.payload;
    const syntheticEmail = phoneToSyntheticEmail(phone);
    const displayName = name || `User ${phone.slice(-4)}`;
    const orgName = companyName || `${displayName} Workspace`;

    if (!isSupabaseConfiguredServer()) {
      return NextResponse.json(
        { error: "Database/Supabase authentication is not configured on this server." },
        { status: 503 }
      );
    }

    const adminClient = createAdminClient();
    let userId = "";
    let userEmail = syntheticEmail;
    let userName = displayName;

    // 1. Check if a user with this phone/syntheticEmail already exists in public.users
    const { data: existingRow } = await adminClient
      .from("users")
      .select("id, email, name")
      .eq("email", syntheticEmail)
      .maybeSingle();

    if (existingRow?.id) {
      userId = existingRow.id;
      userEmail = existingRow.email || syntheticEmail;
      userName = existingRow.name || displayName;
    } else {
      // 2. Create Supabase Auth user (or handle already-registered auth user)
      const randomPassword = crypto.randomBytes(24).toString("hex");
      const created = await adminClient.auth.admin.createUser({
        email: syntheticEmail,
        phone,
        password: randomPassword,
        email_confirm: true,
        phone_confirm: true,
        user_metadata: { name: displayName, companyName: orgName, phone },
      });

      if (created.data?.user?.id) {
        userId = created.data.user.id;
      } else {
        const msg = (created.error?.message || "").toLowerCase();
        if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
          // Look up by auth listUsers filtered fallback only when createUser reports duplicate
          const { data: listRes } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
          const matched = listRes?.users?.find(
            (u) => u.email === syntheticEmail || u.phone === phone || u.phone === phone.replace(/^\+/, "")
          );
          if (matched) {
            userId = matched.id;
            userEmail = matched.email || syntheticEmail;
            userName = (matched.user_metadata?.name as string) || displayName;
          }
        }
        if (!userId) {
          return NextResponse.json(
            { error: created.error?.message || "Failed to provision phone user account." },
            { status: 500 }
          );
        }
      }
    }

    if (mode === "SIGN_IN" && !existingRow?.id) {
      // If signing in with an existing auth user, check membership; if brand new, provision cleanly
      const existingTenant = await resolveTenantFromMemberships(adminClient, userId);
      if (existingTenant) {
        await setSessionCookie({
          userId,
          email: userEmail,
          name: userName,
          organizationId: existingTenant.organizationId,
          workspaceId: existingTenant.workspaceId,
          role: existingTenant.role,
        });

        return NextResponse.json({
          success: true,
          user: { id: userId, email: userEmail, name: userName, phone },
          session: {
            organizationId: existingTenant.organizationId,
            workspaceId: existingTenant.workspaceId,
            role: existingTenant.role,
          },
        });
      }
    }

    const tenant = await resolveOrProvisionTenant(
      adminClient,
      { id: userId, email: userEmail, user_metadata: { name: userName, companyName: orgName } },
      { name: userName, companyName: orgName }
    );
    if (!tenant) {
      throw new TenantProvisioningError("Failed to resolve or provision tenant workspace.");
    }

    await setSessionCookie({
      userId,
      email: userEmail,
      name: userName,
      organizationId: tenant.organizationId,
      workspaceId: tenant.workspaceId,
      role: tenant.role,
    });

    await writeAuditLog({
      workspaceId: tenant.workspaceId,
      actorId: userId,
      action: mode === "SIGN_UP" ? "USER_SIGNUP_SMS_OTP" : "USER_LOGIN_SMS_OTP",
      entityType: "User",
      entityId: userId,
      metadata: { phone, provider: "smscloudhub" },
      ipAddress: req.headers.get("x-forwarded-for") || undefined,
    }).catch(() => undefined);

    return NextResponse.json({
      success: true,
      user: { id: userId, email: userEmail, name: userName, phone },
      session: {
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        role: tenant.role,
      },
    });
  } catch (err: any) {
    if (err instanceof TenantProvisioningError) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
    console.error("[OTP_VERIFY_ERROR]", err);
    return NextResponse.json({ error: err?.message || "Failed to verify OTP" }, { status: 500 });
  }
}
