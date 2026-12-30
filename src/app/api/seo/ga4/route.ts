import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import {
  fetchGa4Report,
  getValidGoogleSeoToken,
  listGa4Properties,
} from "@/lib/seo/google-seo-client";
import {
  forbiddenResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const instance = "/api/seo/ga4";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const tokenInfo = await getValidGoogleSeoToken(context.workspaceId, context.userId);
    if (!tokenInfo) {
      return NextResponse.json({
        success: true,
        connected: false,
        properties: [],
        diagnostic: `No active GOOGLE_SEO token found for workspace ${context.workspaceId}`,
      });
    }

    const properties = await listGa4Properties(tokenInfo.accessToken);
    const requestedProp = new URL(req.url).searchParams.get("propertyId");
    const activePropertyId =
      requestedProp && properties.some((p) => p.propertyId === requestedProp)
        ? requestedProp
        : properties[0]?.propertyId;

    if (!activePropertyId) {
      return NextResponse.json({
        success: true,
        connected: true,
        properties: [],
        propertyId: null,
        channels: [],
        landingPages: [],
      });
    }

    const report = await fetchGa4Report({
      accessToken: tokenInfo.accessToken,
      propertyId: activePropertyId,
      days: 90,
    });

    return NextResponse.json({
      success: true,
      connected: true,
      properties,
      propertyId: activePropertyId,
      ...report,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to fetch GA4 data", instance);
  }
}
