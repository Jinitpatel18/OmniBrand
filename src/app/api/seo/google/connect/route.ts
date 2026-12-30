import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { requirePermission } from "@/lib/auth/rbac";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveTenantFromMemberships } from "@/lib/auth/tenant-resolution";
import {
  createGoogleSeoOAuthState,
  getGoogleSeoConfig,
  GOOGLE_SEO_OAUTH_SCOPES,
  isGoogleSeoConfigured,
} from "@/lib/seo/google-seo-client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/seo/google/connect
 * Starts Google OAuth for Search Console (webmasters.readonly) & GA4 (analytics.readonly).
 */
export async function GET(req: NextRequest) {
  try {
    if (!isGoogleSeoConfigured()) {
      return NextResponse.json(
        { error: "Google OAuth is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET missing)." },
        { status: 503 }
      );
    }

    const context = await resolveRequestContext(req);
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    let workspaceId = context.workspaceId;
    let userId = context.userId;
    let organizationId = context.organizationId;

    if (!UUID_RE.test(workspaceId) && isSupabaseConfiguredServer()) {
      const supabase = createServerSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.user) {
        const tenant = await resolveTenantFromMemberships(
          createAdminClient(),
          session.user.id
        ).catch(() => null);
        if (tenant?.workspaceId && tenant?.organizationId) {
          userId = session.user.id;
          workspaceId = tenant.workspaceId;
          organizationId = tenant.organizationId;
        }
      }
    }

    if (!UUID_RE.test(workspaceId)) {
      const { appUrl } = getGoogleSeoConfig(req.nextUrl.origin);
      return NextResponse.redirect(`${appUrl}/seo-geo?google_seo_error=sign_in_required`);
    }

    await requirePermission(userId, workspaceId, "analytics:read");

    const state = createGoogleSeoOAuthState({
      workspaceId,
      userId,
      organizationId,
    });

    const { clientId, redirectUri } = getGoogleSeoConfig(req.nextUrl.origin);
    const dialog = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    dialog.searchParams.set("client_id", clientId);
    dialog.searchParams.set("redirect_uri", redirectUri);
    dialog.searchParams.set("response_type", "code");
    dialog.searchParams.set("scope", GOOGLE_SEO_OAUTH_SCOPES.join(" "));
    dialog.searchParams.set("state", state);
    dialog.searchParams.set("access_type", "offline");
    dialog.searchParams.set("prompt", "consent");

    return NextResponse.redirect(dialog.toString());
  } catch (error: any) {
    const status = error?.statusCode === 403 ? 403 : error?.statusCode === 401 ? 401 : 400;
    return NextResponse.json(
      { error: error?.message || "Failed to start Google Search Console / GA4 connection" },
      { status }
    );
  }
}
