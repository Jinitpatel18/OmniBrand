import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateSocialCopy } from "@/lib/ai/gemini-client";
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

const GenerateCopySchema = z.object({
  prompt: z.string().min(1, "Prompt or topic is required"),
  brandName: z.string().default("OmniBrand"),
  platform: z.string().default("INSTAGRAM"),
  toneKeywords: z.array(z.string()).optional(),
  toneDirectives: z.string().optional(),
  industry: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const instance = "/api/ai/generate";
  try {
    const context = await resolveRequestContext(req, { requireWorkspace: false });
    if (context.workspaceId) {
      await requirePermission(context.userId, context.workspaceId, "content:create");
    }

    // Rate limit: 30 copy generations per minute per user
    const rate = checkRateLimit(`ai-gen:${context.userId}`, 30, 60_000);
    if (!rate.allowed) {
      return problemResponse(429, "Too Many Requests", "AI copy generation rate limit exceeded. Please wait before retrying.", instance);
    }

    const body = await req.json().catch(() => ({}));

    const parsed = GenerateCopySchema.safeParse(body);
    if (!parsed.success) {
      return badRequestResponse("Validation failed for AI generation prompt", instance);
    }

    // Meter AI credit consumption (2 credits per copy generation)
    const creditCheck = await deductAiCredits(context.organizationId, 2);
    if (!creditCheck.ok) {
      return problemResponse(402, "AI Quota Exceeded", "Organization AI credit limit reached.", instance);
    }

    const result = await generateSocialCopy(parsed.data);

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
    console.error("[AI_GENERATE_ERROR]", err);
    return serverErrorResponse(err.message || "Failed to generate AI copy", instance);
  }
}

