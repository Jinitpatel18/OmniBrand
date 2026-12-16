import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth/session";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * P0 fix (2026-12-16): unified logout behavior. /logout previously
 * only cleared the custom cookie and never revoked the Supabase
 * session (unlike /signout). Both endpoints now do exactly the same
 * thing — revoke Supabase session (when configured), audit, clear
 * the custom cookie — so either path fully signs the user out.
 * Both routes are kept for backward compatibility with existing
 * clients; new code should prefer /signout.
 */
export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSession();

    if (isSupabaseConfiguredServer()) {
      try {
        await createServerSupabaseClient().auth.signOut();
      } catch {
        // Supabase sign-out failure must not block local cookie clearing.
      }
    }

    if (sessionUser) {
      await writeAuditLog({
        workspaceId: sessionUser.workspaceId,
        organizationId: sessionUser.organizationId,
        actorId: sessionUser.userId,
        action: "USER_LOGOUT",
        entityType: "User",
        entityId: sessionUser.userId,
        metadata: { email: sessionUser.email },
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });
    }

    await clearSessionCookie();
    return NextResponse.json({ success: true, message: "Logged out successfully" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to log out.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
