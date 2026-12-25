import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { requirePermission } from "@/lib/auth/rbac";
import { getMetaConfig, isMetaConfigured } from "@/lib/env";
import { createMetaOAuthState, META_OAUTH_SCOPES, type MetaOAuthState } from "@/lib/meta/oauth-state";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/meta/connect?platform=FACEBOOK|INSTAGRAM|BOTH
 * Starts the Meta OAuth dialog. Requires a valid OmniBrand session +
 * workspace scope (enforced by middleware) and the "campaign:publish"
 * permission. Redirects the browser to Facebook; Meta returns to
 * /api/meta/callback with ?code&state.
 */
export async function GET(req: NextRequest) {
  try {
    if (!isMetaConfigured()) {
      return NextResponse.json(
        { error: "Meta integration is not configured on this server (META_APP_ID / META_APP_SECRET missing)." },
        { status: 503 }
      );
    }

    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "campaign:publish");

    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_RE.test(context.workspaceId)) {
      const { appUrl } = getMetaConfig();
      return NextResponse.redirect(`${appUrl}/social-hub?meta_error=sign_in_required`);
    }

    const rawPlatform = (req.nextUrl.searchParams.get("platform") || "BOTH").toUpperCase();
    const platform: MetaOAuthState["platform"] =
      rawPlatform === "FACEBOOK" || rawPlatform === "INSTAGRAM" ? rawPlatform : "BOTH";

    const state = createMetaOAuthState({
      workspaceId: context.workspaceId,
      userId: context.userId,
      organizationId: context.organizationId,
      platform,
    });

    const { appId, graphVersion, redirectUri } = getMetaConfig();
    const dialog = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
    dialog.searchParams.set("client_id", appId);
    dialog.searchParams.set("redirect_uri", redirectUri);
    dialog.searchParams.set("state", state);
    dialog.searchParams.set("scope", META_OAUTH_SCOPES.join(","));
    dialog.searchParams.set("response_type", "code");
    dialog.searchParams.set("auth_type", "rerequest");

    return NextResponse.redirect(dialog.toString());
  } catch (error: any) {
    const status = error?.statusCode === 403 ? 403 : error?.statusCode === 401 ? 401 : 400;
    return NextResponse.json({ error: error?.message || "Failed to start Meta connection" }, { status });
  }
}
