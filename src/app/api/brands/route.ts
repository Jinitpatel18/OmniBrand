import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { Brand } from "@/types";
import { MOCK_BRANDS } from "@/lib/mock-data/tenancy";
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

const CreateBrandSchema = z.object({
  name: z.string().min(1, "Brand name is required"),
  tagline: z.string().optional().default(""),
  description: z.string().optional().default(""),
  industry: z.string().optional().default("General"),
  website: z.string().optional().default("https://"),
  primaryColor: z.string().optional().default("#3B82F6"),
  secondaryColor: z.string().optional().default("#0F172A"),
  accentColor: z.string().optional().default("#F43F5E"),
  fontHeading: z.string().optional().default("Plus Jakarta Sans"),
  fontBody: z.string().optional().default("Plus Jakarta Sans"),
  toneKeywords: z.array(z.string()).optional().default(["Modern", "Professional"]),
  toneDirectives: z.string().optional().default("Speak with bold clarity and strategic precision."),
  targetAudience: z.string().optional().default("Modern digital audience"),
});

export async function GET(request: NextRequest) {
  const instance = "/api/brands";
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
    let dbBrands: any[] | null = null;
    let queryError: any = null;

    try {
      const res = await supabaseAdmin
        .from("brands")
        .select("*, brand_kits(*)")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false });
      dbBrands = res.data;
      queryError = res.error;
    } catch (dbErr) {
      queryError = dbErr;
    }

    if (queryError) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[BRANDS_GET_DEV_FALLBACK]", queryError);
        dbBrands = null;
      } else {
        console.error("[BRANDS_GET_ERROR]", queryError);
        return serverErrorResponse(`Database error fetching brands: ${queryError.message}`, instance);
      }
    }

    let formattedBrands: Brand[] = (dbBrands || []).map((b: any) => {
      const bk = Array.isArray(b.brand_kits) ? b.brand_kits[0] : b.brand_kits;
      return {
        id: b.id,
        workspaceId: context.workspaceId,
        name: b.name,
        slug: b.slug,
        tagline: b.tagline || "",
        description: b.description || "",
        industry: b.industry || "General",
        website: b.website || "https://",
        isActive: b.is_active ?? true,
        createdAt: b.created_at,
        brandKit: {
          id: bk?.id || `bk-${b.id}`,
          brandId: b.id,
          primaryColor: bk?.primary_color || "#3B82F6",
          secondaryColor: bk?.secondary_color || "#0F172A",
          accentColor: bk?.accent_color || "#F43F5E",
          fontHeading: bk?.font_heading || "Plus Jakarta Sans",
          fontBody: bk?.font_body || "Plus Jakarta Sans",
          toneKeywords: bk?.tone_keywords || ["Modern", "Professional"],
          toneDirectives: bk?.tone_directives || "Speak with bold clarity and strategic precision.",
          targetAudience: bk?.target_audience || "Global digital audience",
          doNotSay: bk?.do_not_say || [],
          mustInclude: bk?.must_include || [],
        },
        knowledgeBase: [],
        socialAccounts: [],
      };
    });

    // In dev mode, if no brands in DB, fallback to mock brands mapped to this workspace
    if (formattedBrands.length === 0 && process.env.NODE_ENV !== "production") {
      formattedBrands = MOCK_BRANDS.map((b) => ({
        ...b,
        workspaceId: context.workspaceId,
      }));
    }

    return NextResponse.json({
      workspaceId: context.workspaceId,
      brands: formattedBrands,
      count: formattedBrands.length,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[BRANDS_GET_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Failed to retrieve brands", instance);
  }
}

export async function POST(request: NextRequest) {
  const instance = "/api/brands";
  try {
    // 1. Resolve & enforce verified tenant context
    const context = await resolveRequestContext(request);

    // 2. Resolve database workspace strictly within tenant
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    // 3. RBAC permission check (managing workspace/brands requires workspace:manage or campaign:create)
    await requirePermission(context.userId, context.workspaceId, "campaign:create");

    // 4. Validate payload with Zod
    const body = await request.json().catch(() => ({}));
    const parseResult = CreateBrandSchema.safeParse(body);
    if (!parseResult.success) {
      const fieldErrors: Record<string, string[]> = {};
      parseResult.error.errors.forEach((e) => {
        const key = e.path.join(".");
        if (!fieldErrors[key]) fieldErrors[key] = [];
        fieldErrors[key].push(e.message);
      });
      return badRequestResponse("Validation failed for brand payload", instance, fieldErrors);
    }

    const valid = parseResult.data;
    const brandSlug = valid.name.toLowerCase().replace(/[^a-z0-9]/g, "-") + "-" + Date.now().toString(36);

    const supabaseAdmin = createAdminClient();

    // 5. Insert brand strictly under this workspace
    let newBrand: any = null;
    let brandErr: any = null;

    try {
      const res = await supabaseAdmin
        .from("brands")
        .insert({
          workspace_id: workspace.id,
          name: valid.name,
          slug: brandSlug,
          tagline: valid.tagline,
          description: valid.description || `${valid.name} brand`,
          industry: valid.industry,
          website: valid.website,
        })
        .select()
        .single();
      newBrand = res.data;
      brandErr = res.error;
    } catch (insertErr) {
      brandErr = insertErr;
    }

    if (brandErr || !newBrand) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[BRAND_INSERT_DEV_FALLBACK]", brandErr);
        newBrand = {
          id: `brand-${Date.now().toString(36)}`,
          workspace_id: workspace.id,
          name: valid.name,
          slug: brandSlug,
          tagline: valid.tagline,
          description: valid.description || `${valid.name} brand`,
          industry: valid.industry,
          website: valid.website,
          is_active: true,
          created_at: new Date().toISOString(),
        };
      } else {
        console.error("[BRAND_INSERT_ERROR]", brandErr);
        return serverErrorResponse(brandErr?.message || "Failed to create brand record", instance);
      }
    }

    // 6. Insert brand kit
    let createdKit: any = null;
    try {
      const kitRes = await supabaseAdmin
        .from("brand_kits")
        .insert({
          brand_id: newBrand.id,
          primary_color: valid.primaryColor,
          secondary_color: valid.secondaryColor,
          accent_color: valid.accentColor,
          font_heading: valid.fontHeading,
          font_body: valid.fontBody,
          tone_keywords: valid.toneKeywords,
          tone_directives: valid.toneDirectives,
          target_audience: valid.targetAudience,
        })
        .select()
        .single();
      createdKit = kitRes.data;
    } catch {
      // In dev fallback or if insert fails, default to kit metadata
    }

    const formattedBrand: Brand = {
      id: newBrand.id,
      workspaceId: context.workspaceId,
      name: newBrand.name,
      slug: newBrand.slug,
      tagline: newBrand.tagline || "",
      description: newBrand.description || "",
      industry: newBrand.industry || "General",
      website: newBrand.website || "https://",
      isActive: newBrand.is_active ?? true,
      createdAt: newBrand.created_at,
      brandKit: {
        id: createdKit?.id || `bk-${newBrand.id}`,
        brandId: newBrand.id,
        primaryColor: valid.primaryColor,
        secondaryColor: valid.secondaryColor,
        accentColor: valid.accentColor,
        fontHeading: valid.fontHeading,
        fontBody: valid.fontBody,
        toneKeywords: valid.toneKeywords,
        toneDirectives: valid.toneDirectives,
        targetAudience: valid.targetAudience,
        doNotSay: [],
        mustInclude: [],
      },
      knowledgeBase: [],
      socialAccounts: [],
    };

    // 7. Write mandatory audit log
    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "BRAND_CREATED",
      entityType: "Brand",
      entityId: newBrand.id,
      metadata: {
        brandName: newBrand.name,
        industry: newBrand.industry,
      },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json(
      {
        success: true,
        brand: formattedBrand,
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
    console.error("[BRANDS_POST_UNEXPECTED]", err);
    return serverErrorResponse(err?.message || "Internal server error creating brand", instance);
  }
}

const UpdateBrandKitSchema = z.object({
  brandId: z.string().min(1, "Brand ID is required"),
  name: z.string().optional(),
  primaryColor: z.string().optional(),
  secondaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  fontHeading: z.string().optional(),
  fontBody: z.string().optional(),
  toneKeywords: z.array(z.string()).optional(),
  toneDirectives: z.string().optional(),
  targetAudience: z.string().optional(),
});

export async function PUT(request: NextRequest) {
  const instance = "/api/brands";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "workspace:manage");

    const body = await request.json().catch(() => ({}));
    const parsed = UpdateBrandKitSchema.safeParse(body);
    if (!parsed.success) {
      return badRequestResponse("Validation failed for brand update payload", instance);
    }

    const { brandId, ...updates } = parsed.data;
    const supabaseAdmin = createAdminClient();

    // Tenant guard: the brand must belong to this workspace before any write.
    const { data: ownedBrand } = await supabaseAdmin
      .from("brands")
      .select("id")
      .eq("id", brandId)
      .eq("workspace_id", workspace.id)
      .maybeSingle();
    if (!ownedBrand) {
      return notFoundResponse(`Brand '${brandId}' not found in workspace`, instance);
    }

    // 1. Update brands table (scoped to workspace)
    const brandUpdates: any = {};
    if (updates.name) brandUpdates.name = updates.name;
    if (updates.primaryColor) brandUpdates.primary_color = updates.primaryColor;

    if (Object.keys(brandUpdates).length > 0) {
      await supabaseAdmin
        .from("brands")
        .update(brandUpdates)
        .eq("id", brandId)
        .eq("workspace_id", workspace.id);
    }

    // 2. Update brand_kits table
    const kitUpdates: any = {};
    if (updates.primaryColor) kitUpdates.primary_color = updates.primaryColor;
    if (updates.secondaryColor) kitUpdates.secondary_color = updates.secondaryColor;
    if (updates.accentColor) kitUpdates.accent_color = updates.accentColor;
    if (updates.fontHeading) kitUpdates.font_heading = updates.fontHeading;
    if (updates.fontBody) kitUpdates.font_body = updates.fontBody;
    if (updates.toneKeywords) kitUpdates.tone_keywords = updates.toneKeywords;
    if (updates.toneDirectives) kitUpdates.tone_directives = updates.toneDirectives;
    if (updates.targetAudience) kitUpdates.target_audience = updates.targetAudience;

    if (Object.keys(kitUpdates).length > 0) {
      await supabaseAdmin
        .from("brand_kits")
        .upsert({
          brand_id: brandId,
          ...kitUpdates,
        });
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "BRAND_UPDATED",
      entityType: "Brand",
      entityId: brandId,
      metadata: updates,
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({
      success: true,
      brandId,
      updated: updates,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[BRANDS_PUT_ERROR]", err);
    return serverErrorResponse(err?.message || "Failed to update brand kit", instance);
  }
}
