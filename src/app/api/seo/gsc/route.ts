import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import {
  fetchGscPerformance,
  getValidGoogleSeoToken,
  listGscSites,
} from "@/lib/seo/google-seo-client";
import {
  badRequestResponse,
  forbiddenResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const instance = "/api/seo/gsc";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const tokenInfo = await getValidGoogleSeoToken(context.workspaceId, context.userId);
    if (!tokenInfo) {
      return NextResponse.json({
        success: true,
        connected: false,
        sites: [],
        diagnostic: `No active GOOGLE_SEO token found for workspace ${context.workspaceId}`,
      });
    }

    const sites = await listGscSites(tokenInfo.accessToken);
    const requestedSite = new URL(req.url).searchParams.get("siteUrl");
    const activeSiteUrl =
      requestedSite && sites.some((s) => s.siteUrl === requestedSite)
        ? requestedSite
        : sites[0]?.siteUrl;

    if (!activeSiteUrl) {
      return NextResponse.json({
        success: true,
        connected: true,
        sites: [],
        siteUrl: null,
        timeseries: [],
        topQueries: [],
        topPages: [],
      });
    }

    const report = await fetchGscPerformance({
      accessToken: tokenInfo.accessToken,
      siteUrl: activeSiteUrl,
      days: 90,
    });

    return NextResponse.json({
      success: true,
      connected: true,
      sites,
      siteUrl: activeSiteUrl,
      ...report,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    if (String(err?.message || "").includes("siteUrl")) {
      return badRequestResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to fetch Search Console data", instance);
  }
}
