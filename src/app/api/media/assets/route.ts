import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace } from "@/lib/db/tenant-resolver";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  problemResponse,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateAssetSchema = z.object({
  name: z.string().optional(),
  url: z.string().url("Valid media URL is required"),
  thumbnailUrl: z.string().url().optional(),
  aspectRatio: z.string().default("SQUARE_1_1"),
  format: z.string().default("PNG"),
  mimeType: z.string().default("image/png"),
  fileSize: z.coerce.number().min(0).default(2048000),
  tags: z.array(z.string()).default([]),
  promptUsed: z.string().optional().default(""),
  modelUsed: z.string().optional().default("FLUX_1_PRO"),
  status: z.string().default("APPROVED"),
});

export async function GET(request: NextRequest) {
  const instance = "/api/media/assets";
  try {
    // 1. Resolve & enforce verified tenant context
    const context = await resolveRequestContext(request);

    // 2. Resolve database workspace strictly within tenant
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    // 3. RBAC permission check
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const supabaseAdmin = createAdminClient();

    // 4. Query strictly bound to workspace_id
    const { data, error } = await supabaseAdmin
      .from("media_assets")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[MEDIA_ASSETS_GET_ERROR]", error);
      return serverErrorResponse(`Database query failed: ${error.message}`, instance);
    }

    return NextResponse.json({
      workspaceId: context.workspaceId,
      assets: data || [],
      count: data?.length || 0,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[MEDIA_ASSETS_GET_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to retrieve media assets", instance);
  }
}

export async function POST(request: NextRequest) {
  const instance = "/api/media/assets";
  try {
    // 1. Resolve & enforce verified tenant context
    const context = await resolveRequestContext(request);

    // 2. Resolve database workspace strictly within tenant
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    // 3. RBAC permission check
    await requirePermission(context.userId, context.workspaceId, "media:upload");

    // 4. Validate input payload
    const body = await request.json().catch(() => ({}));
    const parseResult = CreateAssetSchema.safeParse(body);
    if (!parseResult.success) {
      const fieldErrors: Record<string, string[]> = {};
      parseResult.error.errors.forEach((e) => {
        const key = e.path.join(".");
        if (!fieldErrors[key]) fieldErrors[key] = [];
        fieldErrors[key].push(e.message);
      });
      return badRequestResponse("Validation failed for media asset payload", instance, fieldErrors);
    }

    const valid = parseResult.data;
    const supabaseAdmin = createAdminClient();

    // 5. Persist strictly bound to workspace_id
    const assetPayload = {
      workspace_id: workspace.id,
      name: valid.name || valid.promptUsed?.slice(0, 50) || "Generated Visual Asset",
      url: valid.url,
      thumbnail_url: valid.thumbnailUrl || valid.url,
      aspect_ratio: valid.aspectRatio,
      format: valid.format,
      mime_type: valid.mimeType,
      file_size: valid.fileSize,
      tags: valid.tags,
      prompt_used: valid.promptUsed,
      model_used: valid.modelUsed,
      status: valid.status,
    };

    const { data: inserted, error } = await supabaseAdmin
      .from("media_assets")
      .insert(assetPayload)
      .select()
      .single();

    if (error || !inserted) {
      console.error("[MEDIA_ASSETS_INSERT_ERROR]", error);
      return serverErrorResponse(error?.message || "Failed to persist media asset record", instance);
    }

    // 6. Write mandatory audit log
    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "MEDIA_ASSET_REGISTERED",
      entityType: "MediaAsset",
      entityId: inserted.id,
      metadata: {
        format: inserted.format,
        fileSize: inserted.file_size,
        mimeType: inserted.mime_type,
      },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json(
      {
        success: true,
        asset: inserted,
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[MEDIA_ASSETS_POST_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Internal server error registering asset", instance);
  }
}
