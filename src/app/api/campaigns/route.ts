import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { MOCK_CAMPAIGNS } from "@/lib/mock-data/campaigns";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace, UUID_REGEX } from "@/lib/db/tenant-resolver";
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

const CreateCampaignSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Campaign name is required"),
  objective: z.string().default("AWARENESS"),
  status: z.string().default("SCHEDULED"),
  budget: z.coerce.number().min(0).default(5000),
  spend: z.coerce.number().min(0).default(0),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  channels: z.array(z.string()).default(["INSTAGRAM", "LINKEDIN"]),
  brandId: z.string().optional(),
  brandName: z.string().optional(),
  caption: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  mediaUrl: z.string().optional(),
  media_url: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const instance = "/api/campaigns";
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

    const { searchParams } = new URL(request.url);
    const brandId = searchParams.get("brandId");

    const supabaseAdmin = createAdminClient();

    // 4. Query strictly bound to workspace_id
    let dbCampaigns: any[] | null = null;
    let queryError: any = null;

    try {
      let query = supabaseAdmin
        .from("campaigns")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false });

      if (brandId && UUID_REGEX.test(brandId)) {
        query = query.eq("brand_id", brandId);
      }

      const res = await query;
      dbCampaigns = res.data;
      queryError = res.error;
    } catch (dbErr) {
      queryError = dbErr;
    }

    if (queryError) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[CAMPAIGNS_GET_DEV_FALLBACK]", queryError);
        dbCampaigns = null;
      } else {
        console.error("[CAMPAIGNS_GET_ERROR]", queryError);
        return serverErrorResponse(`Database error fetching campaigns: ${queryError.message}`, instance);
      }
    }

    let campaigns = dbCampaigns || [];
    if (campaigns.length === 0 && process.env.NODE_ENV !== "production") {
      campaigns = MOCK_CAMPAIGNS.map((c: any) => ({
        ...c,
        workspaceId: context.workspaceId,
      }));
    }

    return NextResponse.json({
      workspaceId: context.workspaceId,
      campaigns,
      count: campaigns.length,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[CAMPAIGNS_GET_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to retrieve campaigns", instance);
  }
}

export async function POST(request: NextRequest) {
  const instance = "/api/campaigns";
  try {
    // 1. Resolve & enforce verified tenant context
    const context = await resolveRequestContext(request);

    // 2. Resolve database workspace strictly within tenant
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    // 3. RBAC permission check
    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    // 4. Validate input payload
    const body = await request.json().catch(() => ({}));
    const parseResult = CreateCampaignSchema.safeParse(body);
    if (!parseResult.success) {
      const fieldErrors: Record<string, string[]> = {};
      parseResult.error.errors.forEach((e) => {
        const key = e.path.join(".");
        if (!fieldErrors[key]) fieldErrors[key] = [];
        fieldErrors[key].push(e.message);
      });
      return badRequestResponse("Validation failed for campaign payload", instance, fieldErrors);
    }

    const validData = parseResult.data;
    const supabaseAdmin = createAdminClient();

    // 5. Resolve or verify brand record strictly inside this workspace
    let targetBrandId = validData.brandId;
    if (!targetBrandId || !UUID_REGEX.test(targetBrandId)) {
      // Find an existing brand in THIS workspace only
      const { data: brandList } = await supabaseAdmin
        .from("brands")
        .select("id")
        .eq("workspace_id", workspace.id)
        .limit(1);

      if (brandList && brandList.length > 0) {
        targetBrandId = brandList[0].id;
      } else {
        // Auto-provision brand strictly for this workspace
        const brandName = validData.brandName || "Core Brand";
        const brandSlug = brandName.toLowerCase().replace(/[^a-z0-9]/g, "-") + "-" + Date.now().toString(36);
        const { data: newBrand, error: brandErr } = await supabaseAdmin
          .from("brands")
          .insert({
            workspace_id: workspace.id,
            name: brandName,
            slug: brandSlug,
            tagline: "Autonomous Marketing Brand",
            description: `Brand for workspace ${workspace.name}`,
            industry: "Design & Technology",
          })
          .select("id")
          .single();

        if (brandErr || !newBrand) {
          return serverErrorResponse("Failed to initialize workspace brand identity", instance);
        }
        targetBrandId = newBrand.id;
      }
    } else {
      // Verify foreign key belongs to this workspace
      const { data: verifiedBrand } = await supabaseAdmin
        .from("brands")
        .select("id")
        .eq("id", targetBrandId)
        .eq("workspace_id", workspace.id)
        .single();

      if (!verifiedBrand) {
        return badRequestResponse(
          `Brand '${targetBrandId}' does not exist or does not belong to workspace '${context.workspaceId}'`,
          instance
        );
      }
    }

    // 6. Build strictly scoped campaign record
    const campaignPayload = {
      workspace_id: workspace.id,
      brand_id: targetBrandId,
      name: validData.name,
      objective: validData.objective,
      status: validData.status,
      budget: validData.budget,
      spend: validData.spend,
      start_date: validData.startDate || new Date().toISOString(),
      end_date: validData.endDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      channels: validData.channels,
      caption: validData.caption || null,
      hashtags: validData.hashtags || [],
      media_url: validData.mediaUrl || validData.media_url || null,
    };

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("campaigns")
      .insert(campaignPayload)
      .select()
      .single();

    if (insertErr || !inserted) {
      console.error("[CAMPAIGN_INSERT_ERROR]", insertErr);
      return serverErrorResponse(insertErr?.message || "Failed to persist campaign", instance);
    }

    // 7. Write mandatory audit log
    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "CAMPAIGN_CREATED",
      entityType: "Campaign",
      entityId: inserted.id,
      metadata: {
        campaignName: inserted.name,
        channels: inserted.channels,
        budget: inserted.budget,
        brandId: targetBrandId,
      },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json(
      {
        success: true,
        campaign: inserted,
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
    console.error("[CAMPAIGNS_POST_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Internal server error creating campaign", instance);
  }
}

const UpdateCampaignSchema = z.object({
  id: z.string().min(1, "Campaign ID is required"),
  name: z.string().optional(),
  objective: z.string().optional(),
  status: z.string().optional(),
  budget: z.coerce.number().optional(),
  spend: z.coerce.number().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  channels: z.array(z.string()).optional(),
  brandId: z.string().optional(),
  caption: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  mediaUrl: z.string().optional(),
  media_url: z.string().optional(),
});

export async function PUT(request: NextRequest) {
  const instance = "/api/campaigns";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    const body = await request.json().catch(() => ({}));
    const parseResult = UpdateCampaignSchema.safeParse(body);
    if (!parseResult.success) {
      return badRequestResponse("Validation failed for campaign update", instance);
    }

    const validData = parseResult.data;
    const supabaseAdmin = createAdminClient();

    const updatePayload: any = {
      updated_at: new Date().toISOString(),
    };
    if (validData.name !== undefined) updatePayload.name = validData.name;
    if (validData.objective !== undefined) updatePayload.objective = validData.objective;
    if (validData.status !== undefined) updatePayload.status = validData.status;
    if (validData.budget !== undefined) updatePayload.budget = validData.budget;
    if (validData.spend !== undefined) updatePayload.spend = validData.spend;
    if (validData.channels !== undefined) updatePayload.channels = validData.channels;
    if (validData.caption !== undefined) updatePayload.caption = validData.caption;
    if (validData.hashtags !== undefined) updatePayload.hashtags = validData.hashtags;
    if (validData.mediaUrl !== undefined || validData.media_url !== undefined) {
      updatePayload.media_url = validData.mediaUrl || validData.media_url;
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("campaigns")
      .update(updatePayload)
      .eq("id", validData.id)
      .eq("workspace_id", workspace.id)
      .select()
      .single();

    if (updateErr) {
      console.error("[CAMPAIGN_UPDATE_ERROR]", updateErr);
      return serverErrorResponse(updateErr.message || "Failed to update campaign", instance);
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "CAMPAIGN_UPDATED",
      entityType: "Campaign",
      entityId: validData.id,
      metadata: updatePayload,
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({
      success: true,
      campaign: updated,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[CAMPAIGNS_PUT_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Internal server error updating campaign", instance);
  }
}

export async function DELETE(request: NextRequest) {
  const instance = "/api/campaigns";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    const { searchParams } = new URL(request.url);
    const idFromQuery = searchParams.get("id");
    const body = idFromQuery ? {} : await request.json().catch(() => ({}));
    const id = idFromQuery || body?.id;

    if (!id || typeof id !== "string" || !UUID_REGEX.test(id)) {
      return badRequestResponse("A valid campaign UUID 'id' is required for deletion", instance);
    }

    const supabaseAdmin = createAdminClient();
    const { error: delErr } = await supabaseAdmin
      .from("campaigns")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspace.id);

    if (delErr) {
      console.error("[CAMPAIGN_DELETE_ERROR]", delErr);
      return serverErrorResponse(delErr.message || "Failed to delete campaign", instance);
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "CAMPAIGN_DELETED",
      entityType: "Campaign",
      entityId: id,
      metadata: { deletedId: id },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({
      success: true,
      deletedId: id,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[CAMPAIGNS_DELETE_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Internal server error deleting campaign", instance);
  }
}
