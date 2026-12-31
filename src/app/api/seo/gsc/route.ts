import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import {
  fetchGscPerformance,
  GoogleSeoReauthError,
  listGscSites,
  withGoogleSeoAccessToken,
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

    const requestedSite = new URL(req.url).searchParams.get("siteUrl");

    const result = await withGoogleSeoAccessToken(
      context.workspaceId,
      context.userId,
      async (accessToken) => {
        const sites = await listGscSites(accessToken);
        const activeSiteUrl =
          requestedSite && sites.some((s) => s.siteUrl === requestedSite)
            ? requestedSite
            : sites[0]?.siteUrl;

        if (!activeSiteUrl) {
          return {
            sites: [],
            siteUrl: null,
            timeseries: [],
            topQueries: [],
            topPages: [],
          };
        }

        const report = await fetchGscPerformance({
          accessToken,
          siteUrl: activeSiteUrl,
          days: 90,
        });

        return { sites, siteUrl: activeSiteUrl, ...report };
      }
    );

    if (!result.ok) {
      return NextResponse.json({
        success: true,
        connected: false,
        needsReconnect: result.needsReconnect,
        sites: [],
        diagnostic: result.reason,
      });
    }

    return NextResponse.json({
      success: true,
      connected: true,
      ...result.data,
    });
  } catch (err: any) {
    if (err instanceof GoogleSeoReauthError) {
      return NextResponse.json({
        success: true,
        connected: false,
        needsReconnect: true,
        sites: [],
        diagnostic: err.message,
      });
    }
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
