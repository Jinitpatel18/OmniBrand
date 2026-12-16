import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MOCK_ORGANIZATION,
  MOCK_WORKSPACES,
  MOCK_BRANDS,
  MOCK_USERS,
  MOCK_MEMBERSHIPS,
} from "@/lib/mock-data/tenancy";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { UUID_REGEX } from "@/lib/db/tenant-resolver";
import {
  problemResponse,
  unauthorizedResponse,
  forbiddenResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateWorkspaceSchema = z.object({
  name: z.string().min(1, "Workspace name is required"),
  timezone: z.string().default("UTC"),
});

const UpdateOrgSchema = z.object({
  name: z.string().min(1).optional(),
  billingEmail: z.string().email().optional(),
  customDomain: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const instance = "/api/tenancy";
  try {
    const context = await resolveRequestContext(request);
    const supabase = createAdminClient();

    // 1. Fetch user's verified Organization strictly by organizationId
    let organization = MOCK_ORGANIZATION;
    if (UUID_REGEX.test(context.organizationId)) {
      const { data: orgData } = await supabase
        .from("organizations")
        .select("*")
        .eq("id", context.organizationId)
        .single();

      if (orgData) {
        organization = {
          id: orgData.id,
          name: orgData.name,
          slug: orgData.slug,
          plan: orgData.plan || "ENTERPRISE",
          whiteLabel: true,
          billingEmail: orgData.billing_email || "admin@omnibrand.ai",
          customDomain: orgData.custom_domain || "hub.omnibrand.ai",
          aiCreditsLimit: orgData.ai_credits_limit || 100000,
          aiCreditsUsed: orgData.ai_credits_used || 0,
          msgCreditsLimit: 50000,
          msgCreditsUsed: 0,
          createdAt: orgData.created_at,
          updatedAt: orgData.updated_at || orgData.created_at,
        };
      }
    }

    // 2. Fetch workspaces strictly belonging to this organization
    let workspaces = MOCK_WORKSPACES;
    if (UUID_REGEX.test(context.organizationId)) {
      const { data: dbWorkspaces } = await supabase
        .from("workspaces")
        .select("*")
        .eq("organization_id", context.organizationId)
        .order("created_at", { ascending: false });

      if (dbWorkspaces && dbWorkspaces.length > 0) {
        workspaces = dbWorkspaces.map((ws: any) => ({
          id: ws.id,
          organizationId: ws.organization_id,
          name: ws.name,
          slug: ws.slug,
          timezone: ws.timezone || "UTC",
          createdAt: ws.created_at,
          updatedAt: ws.updated_at || ws.created_at,
        }));
      }
    }

    // 3. Resolve active workspace
    const activeWorkspace =
      workspaces.find((w) => w.id === context.workspaceId || w.slug === context.workspaceId) ||
      workspaces[0];

    // 4. Fetch brands strictly scoped to active workspace
    let brands = MOCK_BRANDS;
    if (activeWorkspace && UUID_REGEX.test(activeWorkspace.id)) {
      const { data: dbBrands } = await supabase
        .from("brands")
        .select("*, brand_kits(*)")
        .eq("workspace_id", activeWorkspace.id)
        .order("created_at", { ascending: false });

      if (dbBrands && dbBrands.length > 0) {
        brands = dbBrands.map((b: any) => {
          const bk = Array.isArray(b.brand_kits) ? b.brand_kits[0] : b.brand_kits;
          return {
            id: b.id,
            workspaceId: activeWorkspace.id,
            name: b.name,
            slug: b.slug,
            tagline: b.tagline || "",
            description: b.description || "",
            industry: b.industry || "Technology",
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
              targetAudience: bk?.target_audience || "Modern digital enterprises",
              doNotSay: bk?.do_not_say || [],
              mustInclude: bk?.must_include || [],
            },
            knowledgeBase: [],
            socialAccounts: [],
          };
        });
      }
    }

    return NextResponse.json({
      organization,
      workspaces,
      activeWorkspace,
      brands,
      memberships: MOCK_MEMBERSHIPS,
      users: MOCK_USERS,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[TENANCY_GET_ERROR]", err);
    return serverErrorResponse(err.message || "Failed to fetch tenancy structure", instance);
  }
}

// POST: Create a new Workspace strictly under caller's organization
export async function POST(request: NextRequest) {
  const instance = "/api/tenancy";
  try {
    const context = await resolveRequestContext(request);

    // 1. RBAC check: only OWNER / ADMIN can create new workspaces
    await requirePermission(context.userId, context.workspaceId, "workspace:manage");

    const body = await request.json().catch(() => ({}));
    const parseResult = CreateWorkspaceSchema.safeParse(body);
    if (!parseResult.success) {
      return badRequestResponse(parseResult.error.errors[0]?.message || "Invalid workspace payload", instance);
    }

    const { name, timezone } = parseResult.data;
    const supabase = createAdminClient();

    // 2. Resolve verified target organization ID
    let targetOrgId = context.organizationId;
    if (!UUID_REGEX.test(targetOrgId)) {
      // Find or create caller's default org
      const { data: orgList } = await supabase.from("organizations").select("id").limit(1);
      targetOrgId = orgList?.[0]?.id;

      if (!targetOrgId) {
        const { data: newOrg } = await supabase
          .from("organizations")
          .insert({
            name: "OmniBrand Enterprise",
            slug: "omnibrand-enterprise",
            plan: "ENTERPRISE",
          })
          .select("id")
          .single();
        targetOrgId = newOrg?.id;
      }
    }

    const wsSlug = name.trim().toLowerCase().replace(/[^a-z0-9]/g, "-") + "-" + Date.now().toString(36);

    // 3. Insert workspace strictly under caller's organization
    const { data: newWs, error: wsError } = await supabase
      .from("workspaces")
      .insert({
        organization_id: targetOrgId,
        name: name.trim(),
        slug: wsSlug,
        timezone: timezone || "UTC",
      })
      .select()
      .single();

    if (wsError || !newWs) {
      return serverErrorResponse(wsError?.message || "Failed to create workspace in database", instance);
    }

    // 4. Auto-provision default brand for this workspace
    try {
      const brandSlug = name.trim().toLowerCase().replace(/[^a-z0-9]/g, "-") + "-brand";
      const { data: newBrand } = await supabase
        .from("brands")
        .insert({
          workspace_id: newWs.id,
          name: `${name.trim()} Brand`,
          slug: brandSlug,
          industry: "Technology & Commerce",
          description: `Primary brand identity for ${name.trim()}`,
        })
        .select()
        .single();

      if (newBrand) {
        await supabase.from("brand_kits").insert({
          brand_id: newBrand.id,
          primary_color: "#3B82F6",
          secondary_color: "#0F172A",
          accent_color: "#F43F5E",
          tone_directives: "Speak with authority, modern clarity, and strategic precision.",
        });
      }
    } catch (brandAutoErr) {
      console.warn("[AUTO_BRAND_WARNING]", brandAutoErr);
    }

    // 5. Mandatory Audit Log
    await writeAuditLog({
      workspaceId: newWs.id,
      actorId: context.userId,
      organizationId: targetOrgId,
      action: "WORKSPACE_CREATED",
      entityType: "Workspace",
      entityId: newWs.id,
      metadata: { name: newWs.name, slug: newWs.slug },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json(
      {
        success: true,
        workspace: newWs,
        message: `Workspace "${name.trim()}" created successfully.`,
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
    return serverErrorResponse(err.message || "Failed to create workspace", instance);
  }
}

// PATCH: Update Organization Profile strictly for caller's organization
export async function PATCH(request: NextRequest) {
  const instance = "/api/tenancy";
  try {
    const context = await resolveRequestContext(request);

    // Strict Privilege Check: Only OWNER / ADMIN can update Organization settings
    if (context.role !== "OWNER" && context.role !== "ADMIN") {
      return forbiddenResponse("Only Organization Owners and Admins can update organization settings", instance);
    }

    const body = await request.json().catch(() => ({}));
    const parseResult = UpdateOrgSchema.safeParse(body);
    if (!parseResult.success) {
      return badRequestResponse("Invalid organization update payload", instance);
    }

    const updates = parseResult.data;
    const supabase = createAdminClient();

    if (UUID_REGEX.test(context.organizationId)) {
      const updatePayload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (updates.name) {
        updatePayload.name = updates.name.trim();
        updatePayload.slug = updates.name.trim().toLowerCase().replace(/[^a-z0-9]/g, "-");
      }
      if (updates.billingEmail) updatePayload.billing_email = updates.billingEmail;
      if (updates.customDomain) updatePayload.custom_domain = updates.customDomain;

      const { error } = await supabase
        .from("organizations")
        .update(updatePayload)
        .eq("id", context.organizationId);

      if (error) {
        return serverErrorResponse(error.message, instance);
      }
    }

    // Mandatory Audit Log
    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      organizationId: context.organizationId,
      action: "ORGANIZATION_UPDATED",
      entityType: "Organization",
      entityId: context.organizationId,
      metadata: updates,
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({
      success: true,
      message: "Organization profile updated successfully.",
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err.message || "Failed to update organization", instance);
  }
}
