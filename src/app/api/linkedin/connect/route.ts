import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { requirePermission } from "@/lib/auth/rbac";
import { getLinkedinConfig, isLinkedinConfigured } from "@/lib/env";
import { createLinkedinOAuthState, LINKEDIN_OAUTH_SCOPES } from "@/lib/linkedin/oauth-state";
import { createServerSupabaseClient, isSupabaseConfiguredServer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveTenantFromMemberships } from "@/lib/auth/tenant-resolution";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    if (!isLinkedinConfigured()) {
      const { appUrl } = getLinkedinConfig();
      return NextResponse.redirect(`${appUrl}/social-hub?linkedin_error=linkedin_not_configured`);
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
      const { appUrl } = getLinkedinConfig();
      return NextResponse.redirect(`${appUrl}/social-hub?linkedin_error=sign_in_required`);
    }

    await requirePermission(userId, workspaceId, "campaign:publish");

    const state = createLinkedinOAuthState({ workspaceId, userId, organizationId });
    const { clientId, redirectUri } = getLinkedinConfig();

    const authUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("scope", LINKEDIN_OAUTH_SCOPES.join(" "));

    return NextResponse.redirect(authUrl.toString());
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to start LinkedIn OAuth" }, { status: err?.statusCode ?? 400 });
  }
}
