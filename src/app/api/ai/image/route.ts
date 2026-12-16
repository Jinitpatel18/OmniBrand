import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateVisualVariants } from "@/lib/ai/image-client";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { checkRateLimit, deductAiCredits } from "@/lib/security/rate-limiter";
import {
  problemResponse,
  badRequestResponse,
  unauthorizedResponse,
  forbiddenResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GenerateImageSchema = z.object({
  prompt: z.string().min(1, "Visual prompt is required"),
  model: z.enum(["FLUX_1_PRO", "DALLE_3", "SDXL_TURBO"]).default("FLUX_1_PRO"),
  aspectRatio: z.enum(["PORTRAIT_4_5", "SQUARE_1_1", "LANDSCAPE_16_9", "VERTICAL_9_16"]).default("PORTRAIT_4_5"),
  brandPrimaryColor: z.string().optional(),
  brandName: z.string().optional(),
  count: z.number().int().min(1).max(8).default(4),
});

export async function POST(req: NextRequest) {
  const instance = "/api/ai/image";
  try {
    const context = await resolveRequestContext(req, { requireWorkspace: false });
    if (context.workspaceId) {
      await requirePermission(context.userId, context.workspaceId, "content:create");
    }

    // Rate limit: 15 image variant batches per minute per user
    const rate = checkRateLimit(`ai-img:${context.userId}`, 15, 60_000);
    if (!rate.allowed) {
      return problemResponse(429, "Too Many Requests", "AI image generation rate limit exceeded. Please wait before retrying.", instance);
    }

    const body = await req.json().catch(() => ({}));

    const parsed = GenerateImageSchema.safeParse(body);
    if (!parsed.success) {
      return badRequestResponse("Validation failed for image generation parameters", instance);
    }

    // Meter AI credit consumption (5 credits per visual variant)
    const creditCost = parsed.data.count * 5;
    const creditCheck = await deductAiCredits(context.organizationId, creditCost);
    if (!creditCheck.ok) {
      return problemResponse(402, "AI Quota Exceeded", "Organization AI credit limit reached.", instance);
    }

    const result = await generateVisualVariants(parsed.data);

    return NextResponse.json({
      success: true,
      workspaceId: context.workspaceId,
      creditsRemaining: creditCheck.limit && creditCheck.creditsUsed !== undefined ? creditCheck.limit - creditCheck.creditsUsed : undefined,
      ...result,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[AI_IMAGE_GENERATE_ERROR]", err);
    return serverErrorResponse(err.message || "Failed to generate AI visual variants", instance);
  }
}
