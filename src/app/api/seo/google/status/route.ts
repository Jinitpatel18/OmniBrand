import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getValidGoogleSeoToken,
  listGa4Properties,
  listGscSites,
} from "@/lib/seo/google-seo-client";
import {
  forbiddenResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const instance = "/api/seo/google/status";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const tokenInfo = await getValidGoogleSeoToken(context.workspaceId);
    if (!tokenInfo) {
      return NextResponse.json({
        success: true,
        connected: false,
        sites: [],
        properties: [],
      });
    }

    const [sites, properties] = await Promise.all([
      listGscSites(tokenInfo.accessToken).catch(() => []),
      listGa4Properties(tokenInfo.accessToken).catch(() => []),
    ]);

    return NextResponse.json({
      success: true,
      connected: true,
      sites,
      properties,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to check Google SEO status", instance);
  }
}

export async function DELETE(req: NextRequest) {
  const instance = "/api/seo/google/status";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const supabaseAdmin = createAdminClient();
    await supabaseAdmin
      .from("social_accounts")
      .delete()
      .eq("workspace_id", context.workspaceId)
      .eq("provider", "GOOGLE_SEO");

    return NextResponse.json({ success: true, connected: false });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to disconnect Google SEO", instance);
  }
}
