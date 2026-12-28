import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { requirePermission } from "@/lib/auth/rbac";
import {
  createYoutubeOAuthState,
  getYoutubeConfig,
  isYoutubeConfigured,
  YOUTUBE_OAUTH_SCOPES,
} from "@/lib/youtube/client";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveTenantFromMemberships } from "@/lib/auth/tenant-resolution";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const { clientId, redirectUri, appUrl } = getYoutubeConfig();
    if (!isYoutubeConfigured()) {
      return NextResponse.redirect(`${appUrl}/social-hub?youtube_error=youtube_not_configured`);
    }

    const context = await resolveRequestContext(req);
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let workspaceId = context.workspaceId;
    let userId = context.userId;
    let organizationId = context.organizationId;

    if (!UUID_RE.test(workspaceId) && isSupabaseConfiguredServer()) {
      const supabase = createServerSupabaseClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const tenant = await resolveTenantFromMemberships(createAdminClient(), session.user.id).catch(() => null);
        if (tenant?.workspaceId && tenant?.organizationId) {
          userId = session.user.id;
          workspaceId = tenant.workspaceId;
          organizationId = tenant.organizationId;
        }
      }
    }

    if (!UUID_RE.test(workspaceId)) {
      return NextResponse.redirect(`${appUrl}/social-hub?youtube_error=sign_in_required`);
    }

    await requirePermission(userId, workspaceId, "campaign:publish");

    const state = createYoutubeOAuthState({ workspaceId, userId, organizationId });
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", YOUTUBE_OAUTH_SCOPES.join(" "));
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("state", state);

    return NextResponse.redirect(url.toString());
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to start YouTube OAuth" }, { status: err?.statusCode ?? 400 });
  }
}
