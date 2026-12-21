import { NextRequest, NextResponse } from "next/server";
import { googleOAuth } from "@/lib/auth/oauth";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { setSessionCookie } from "@/lib/auth/session";
import { resolveOrProvisionTenant } from "@/lib/auth/tenant-resolution";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * P0 fix (2026-12-16): previously every Google callback was signed
 * into the shared demo tenant ("org-apex-holding"/"ws-prod-01") with
 * a mock profile default. Now:
 * - OAuth `state` must match the state cookie set by /api/auth/login.
 * - The verified Google profile is bridged to a real Supabase user
 *   (create-on-first-OAuth-signup, email already provider-verified).
 * - Tenant comes from `memberships` (provisioned fail-closed) —
 *   no shared/hardcoded tenant in production.
 * - Mock profile path is development-only.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const ipAddress = req.headers.get("x-forwarded-for") || "127.0.0.1";

    if (!code) {
      return NextResponse.json({ error: "Missing OAuth authorization code." }, { status: 400 });
    }

    // CSRF: state issued by /api/auth/login must round-trip.
    // Missing state cookie or missing state param is rejected (no bypass).
    const expectedState = req.cookies.get("oauth_state")?.value;
    if (!expectedState || !state || state !== expectedState) {
      return NextResponse.json({ error: "Invalid OAuth state." }, { status: 400 });
    }

    const codeVerifier = req.cookies.get("oauth_code_verifier")?.value;
    const profile = await googleOAuth.exchangeCodeForProfile(code, codeVerifier);
    if (!profile.email) {
      return NextResponse.json({ error: "OAuth profile did not include an email." }, { status: 400 });
    }

    // --- Supabase Auth path (both local dev & production when configured) ---
    if (isSupabaseConfiguredServer()) {
      const supabase = createServerSupabaseClient();
      const adminClient = createAdminClient();

      const getSupabaseUser = async () => {
        const linkRes = await adminClient.auth.admin.generateLink({ type: "magiclink", email: profile.email });
        if (linkRes.data?.properties?.hashed_token) {
          const verifyRes = await supabase.auth.verifyOtp({
            token_hash: linkRes.data.properties.hashed_token,
            type: "magiclink",
          });
          return verifyRes.data?.user ?? null;
        }
        return null;
      };

      let user = await getSupabaseUser();
      if (!user) {
        // First OAuth sign-in: create the account (Google already verified the email).
        const created = await adminClient.auth.admin.createUser({
          email: profile.email,
          email_confirm: true,
          user_metadata: { name: profile.name, avatarUrl: profile.avatarUrl ?? null, provider: "google" },
        });
        if (created.error || !created.data?.user) {
          return NextResponse.json({ error: "Could not create your account. Please try signing in with email." }, { status: 400 });
        }
        user = await getSupabaseUser();
        if (!user) user = created.data.user;
      }

      const tenant = await resolveOrProvisionTenant(adminClient, user, { name: profile.name });
      if (!tenant) {
        return NextResponse.json({ error: "Your workspace could not be prepared. Please contact support." }, { status: 500 });
      }

      await setSessionCookie({
        userId: user.id,
        email: profile.email,
        name: profile.name,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        role: tenant.role,
      });

      await writeAuditLog({
        workspaceId: tenant.workspaceId,
        organizationId: tenant.organizationId,
        actorId: user.id,
        action: "OAUTH_LOGIN_SUCCESS",
        entityType: "User",
        entityId: user.id,
        metadata: { email: profile.email, provider: "google" },
        ipAddress,
      });

      const res = NextResponse.redirect(new URL("/brand-workspace", req.url));
      res.cookies.delete("oauth_state");
      res.cookies.delete("oauth_code_verifier");
      return res;
    }

    // --- Development-only mock path (deterministic sandbox profile) ---
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Authentication is not configured on the server." }, { status: 503 });
    }

    const sessionUser = {
      userId: `usr-${profile.providerId.slice(-6)}`,
      email: profile.email,
      name: profile.name,
      organizationId: `org-${profile.providerId.slice(-6)}`,
      workspaceId: `ws-${profile.providerId.slice(-6)}`,
      role: "OWNER" as const,
    };

    await setSessionCookie(sessionUser);
    await writeAuditLog({
      workspaceId: sessionUser.workspaceId,
      organizationId: sessionUser.organizationId,
      actorId: sessionUser.userId,
      action: "OAUTH_LOGIN_SUCCESS",
      entityType: "User",
      entityId: sessionUser.userId,
      metadata: { email: profile.email, provider: "google", mode: "local_dev" },
      ipAddress,
    });

    const res = NextResponse.redirect(new URL("/brand-workspace", req.url));
    res.cookies.delete("oauth_state");
    return res;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "OAuth callback failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
