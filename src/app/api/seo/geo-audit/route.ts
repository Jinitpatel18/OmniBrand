import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { runLiveGeoAudit } from "@/lib/seo/live-auditor";
import {
  badRequestResponse,
  forbiddenResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const Schema = z.object({
  url: z.string().min(1, "Website URL is required"),
  brandName: z.string().optional(),
  industry: z.string().optional(),
  brandId: z.string().optional(),
});

/**
 * POST /api/seo/geo-audit
 * Audits a live domain for Generative Engine Optimization (GEO / AEO):
 * AI bot crawlability, /llms.txt, JSON-LD Schema.org entities, and
 * generates ready-to-deploy llms.txt + FAQPage JSON-LD.
 */
export async function POST(req: NextRequest) {
  const instance = "/api/seo/geo-audit";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return badRequestResponse(parsed.error.errors[0]?.message || "Invalid URL", instance);
    }

    const result = await runLiveGeoAudit({
      url: parsed.data.url,
      brandName: parsed.data.brandName,
      industry: parsed.data.industry,
    });

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "GEO_LIVE_AUDIT_RUN",
      entityType: "Brand",
      entityId: parsed.data.brandId || context.workspaceId,
      metadata: {
        url: result.url,
        readinessScore: result.readinessScore,
        detectedSchemas: result.detectedSchemas,
      },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({ success: true, geoAudit: result });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    if (
      String(err?.message || "").includes("URL") ||
      String(err?.message || "").includes("Private") ||
      String(err?.message || "").includes("Invalid")
    ) {
      return badRequestResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to run live GEO audit", instance);
  }
}
