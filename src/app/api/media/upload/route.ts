import { NextRequest, NextResponse } from "next/server";
import { validateMediaUpload } from "@/lib/media/processor";
import { createPresignedUploadUrl } from "@/lib/media/storage";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  unauthorizedResponse,
  forbiddenResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const instance = "/api/media/upload";
  try {
    const context = await resolveRequestContext(req);
    const body = await req.json().catch(() => ({}));
    const { fileName, contentType, fileSizeBytes } = body;

    if (!fileName || !contentType || typeof fileSizeBytes !== "number") {
      return badRequestResponse("fileName, contentType, and fileSizeBytes are required", instance);
    }

    // 1. RBAC permission check using verified tenant context
    await requirePermission(context.userId, context.workspaceId, "media:upload");

    // 2. MIME & Size Validation
    const validation = validateMediaUpload(contentType, fileSizeBytes);
    if (!validation.isValid) {
      return badRequestResponse(validation.error || "Invalid media file", instance);
    }

    // 3. Generate presigned upload URL
    const presigned = createPresignedUploadUrl({
      workspaceId: context.workspaceId,
      fileName,
      contentType,
      fileSizeBytes,
    });

    // 4. Audit Log
    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      organizationId: context.organizationId,
      action: "MEDIA_UPLOAD_PRESIGNED_GENERATED",
      entityType: "MediaAsset",
      entityId: presigned.assetKey,
      metadata: { fileName, contentType, fileSizeBytes },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({
      success: true,
      uploadUrl: presigned.uploadUrl,
      assetKey: presigned.assetKey,
      cdnUrl: presigned.cdnUrl,
      headers: presigned.headers,
      expiresInSeconds: presigned.expiresInSeconds,
      mediaType: validation.mediaType,
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError || error.statusCode === 401) {
      return unauthorizedResponse(error.message, instance);
    }
    if (error instanceof ForbiddenError || error instanceof TenantContextError || error.statusCode === 403) {
      return forbiddenResponse(error.message, instance);
    }
    return serverErrorResponse(error.message || "Failed to generate upload URL", instance);
  }
}
