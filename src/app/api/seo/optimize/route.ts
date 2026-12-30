import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { runLiveContentOptimization } from "@/lib/seo/live-auditor";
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
  targetKeyword: z.string().optional(),
  brandName: z.string().optional(),
  brandId: z.string().optional(),
});

/**
 * POST /api/seo/optimize
 * Crawls a live URL and returns AI-powered Title, Meta Description, Heading,
 * and Internal Linking recommendations.
 */
export async function POST(req: NextRequest) {
  const instance = "/api/seo/optimize";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return badRequestResponse(parsed.error.errors[0]?.message || "Invalid request", instance);
    }

    const optimization = await runLiveContentOptimization({
      url: parsed.data.url,
      targetKeyword: parsed.data.targetKeyword,
      brandName: parsed.data.brandName,
    });

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "SEO_CONTENT_OPTIMIZED",
      entityType: "Brand",
      entityId: parsed.data.brandId || context.workspaceId,
      metadata: {
        url: optimization.url,
        score: optimization.searchIntentAlignmentScore,
      },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({ success: true, optimization });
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
    return serverErrorResponse(err?.message || "Failed to optimize content", instance);
  }
}
