import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveTenantFromMemberships } from "@/lib/auth/tenant-resolution";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * P0 fix (2026-12-16): previously only the custom HMAC cookie was
 * honored, so users authenticated directly via the Supabase SDK
 * were reported as logged out. Now: custom session first, then a
 * validated Supabase session (auth.getUser) with tenant resolved
 * READ-ONLY from `memberships` (no provisioning on a read path).
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (session) {
    return NextResponse.json({
      authenticated: true,
      user: {
        userId: session.userId,
        email: session.email,
        name: session.name,
        workspaceId: session.workspaceId,
        organizationId: session.organizationId,
        role: session.role,
        mfaVerified: session.mfaVerified || false,
      },
    });
  }

  if (isSupabaseConfiguredServer()) {
    try {
      const supabase = createServerSupabaseClient();
      const { data, error } = await supabase.auth.getUser();
      const user = data?.user;
      if (!error && user) {
        let tenant = null;
        try {
          tenant = await resolveTenantFromMemberships(createAdminClient(), user.id);
        } catch {
          tenant = null; // read-only lookup failure must not break identity response
        }
        return NextResponse.json({
          authenticated: true,
          user: {
            userId: user.id,
            email: user.email,
            name: user.user_metadata?.name || user.email?.split("@")[0] || null,
            workspaceId: tenant?.workspaceId ?? null,
            organizationId: tenant?.organizationId ?? null,
            role: tenant?.role ?? "VIEWER",
            mfaVerified: false,
          },
        });
      }
    } catch {
      // fall through to 401 below
    }
  }

  void req;
  return NextResponse.json(
    { authenticated: false, error: "Unauthorized", message: "No active session found." },
    { status: 401 },
  );
}
