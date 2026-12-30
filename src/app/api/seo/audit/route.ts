import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { runLiveSiteAudit } from "@/lib/seo/live-auditor";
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
  brandId: z.string().optional(),
});

/**
 * POST /api/seo/audit
 * Performs a real-time crawl of the target website URL + robots.txt +
 * sitemap.xml + llms.txt + Google PageSpeed Insights (when available).
 */
export async function POST(req: NextRequest) {
  const instance = "/api/seo/audit";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return badRequestResponse(parsed.error.errors[0]?.message || "Invalid URL", instance);
    }

    const result = await runLiveSiteAudit(parsed.data.url);

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "SEO_LIVE_AUDIT_RUN",
      entityType: "Brand",
      entityId: parsed.data.brandId || context.workspaceId,
      metadata: {
        url: result.finalUrl,
        healthScore: result.healthScore,
        issuesCount: result.issues.length,
      },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({ success: true, audit: result });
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
    return serverErrorResponse(err?.message || "Failed to run live site audit", instance);
  }
}
