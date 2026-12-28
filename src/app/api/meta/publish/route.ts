import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveRequestContext } from "@/lib/context/request-context";
import { requirePermission } from "@/lib/auth/rbac";
import { publishViaMeta } from "@/lib/meta/publisher";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const Schema = z.object({
  platform: z.enum(["FACEBOOK", "INSTAGRAM"]),
  caption: z.string().min(1).max(63206),
  mediaUrls: z.array(z.string().url()).optional().default([]),
  linkUrl: z.string().url().optional(),
  socialAccountId: z.string().optional(),
});

/**
 * POST /api/meta/publish — publish immediately to the connected Meta
 * account (one-click "Post now" / connection test). Scheduled posts go
 * through POST /api/publish with `scheduledAt` and are executed by the
 * Docker worker.
 */
export async function POST(req: NextRequest) {
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "campaign:publish");

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Validation failed" }, { status: 400 });
    }
    const { platform, caption, mediaUrls, linkUrl, socialAccountId } = parsed.data;

    const result = await publishViaMeta({
      workspaceId: context.workspaceId,
      platform,
      caption,
      mediaUrls,
      linkUrl,
      socialAccountId,
    });

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: result.success ? "META_POST_PUBLISHED" : "META_POST_FAILED",
      entityType: "SocialAccount",
      entityId: platform,
      metadata: { platform, postId: result.postId, error: result.errorMessage },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json(
      result.success
        ? { success: true, platform, postId: result.postId, url: result.externalUrl }
        : { success: false, platform, error: result.errorMessage, errorCode: result.errorCode },
      { status: result.success ? 200 : 502 }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Meta publish failed" }, { status: error?.statusCode ?? 400 });
  }
}
