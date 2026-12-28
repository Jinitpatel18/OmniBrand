import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  badRequestResponse,
  forbiddenResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PUBLIC_BUCKET = "omnibrand-public-media";
const MAX_BYTES = 50 * 1024 * 1024; // 50 MB (images + 30s Shorts/Reels clips)

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

/**
 * POST /api/media/upload-public
 * Uploads a raster image (PNG/JPEG/WebP) to a public Supabase Storage bucket
 * and returns a publicly reachable HTTPS URL suitable for Meta Graph API
 * (Facebook Page photos & Instagram media containers).
 */
export async function POST(req: NextRequest) {
  const instance = "/api/media/upload-public";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "content:create");

    let buffer: Buffer;
    let contentType = "image/png";

    const reqContentType = req.headers.get("content-type") || "";
    if (reqContentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return badRequestResponse("Missing 'file' field in multipart form data", instance);
      }
      contentType = file.type || "image/png";
      if (!ALLOWED_TYPES.has(contentType)) {
        return badRequestResponse(`Unsupported image type '${contentType}'. Use PNG, JPEG, or WebP.`, instance);
      }
      if (file.size > MAX_BYTES) {
        return badRequestResponse("Image exceeds 10 MB limit", instance);
      }
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = await req.json().catch(() => ({}));
      const dataUrl = typeof body?.dataUrl === "string" ? body.dataUrl : "";
      const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
      if (!match) {
        return badRequestResponse("Expected multipart 'file' or base64 dataUrl (PNG/JPEG/WebP)", instance);
      }
      contentType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
      buffer = Buffer.from(match[2], "base64");
      if (buffer.byteLength > MAX_BYTES) {
        return badRequestResponse("Image exceeds 10 MB limit", instance);
      }
    }

    const supabaseAdmin = createAdminClient();
    const { data: existingBucket } = await supabaseAdmin.storage.getBucket(PUBLIC_BUCKET);
    if (!existingBucket) {
      const { error: bucketErr } = await supabaseAdmin.storage.createBucket(PUBLIC_BUCKET, {
        public: true,
        fileSizeLimit: MAX_BYTES,
        allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
      });
      if (bucketErr && !String(bucketErr.message || "").toLowerCase().includes("already exists")) {
        return serverErrorResponse(`Failed to initialize public media bucket: ${bucketErr.message}`, instance);
      }
    }

    const ext =
      contentType === "image/jpeg"
        ? "jpg"
        : contentType === "image/webp"
        ? "webp"
        : contentType === "video/mp4"
        ? "mp4"
        : contentType === "video/webm"
        ? "webm"
        : contentType === "video/quicktime"
        ? "mov"
        : "png";
    const objectPath = `${context.workspaceId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error: uploadErr } = await supabaseAdmin.storage
      .from(PUBLIC_BUCKET)
      .upload(objectPath, buffer, { contentType, upsert: false });

    if (uploadErr) {
      return serverErrorResponse(`Supabase Storage upload failed: ${uploadErr.message}`, instance);
    }

    const { data: publicUrlData } = supabaseAdmin.storage.from(PUBLIC_BUCKET).getPublicUrl(objectPath);
    return NextResponse.json({
      success: true,
      publicUrl: publicUrlData.publicUrl,
      path: objectPath,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to upload public media", instance);
  }
}
