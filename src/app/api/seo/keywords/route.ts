import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace, UUID_REGEX } from "@/lib/db/tenant-resolver";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import type { SearchIntent, TrackedKeywordItem } from "@/types/seo";
import {
  badRequestResponse,
  forbiddenResponse,
  notFoundResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateSchema = z.object({
  brandId: z.string().min(1, "brandId is required"),
  keyword: z.string().min(1, "keyword is required").max(120),
  targetUrl: z.string().optional(),
});

function inferIntent(keyword: string): SearchIntent {
  const k = keyword.toLowerCase();
  if (/(buy|price|pricing|demo|book|trial|signup|download|get)\b/.test(k)) return "TRANSACTIONAL";
  if (/(best|top|vs|compare|alternative|review|software|platform|tool)\b/.test(k)) return "COMMERCIAL";
  if (/(how|what|why|guide|tutorial|tips|examples)\b/.test(k)) return "INFORMATIONAL";
  return "COMMERCIAL";
}

function estimateDifficulty(keyword: string): number {
  const words = keyword.trim().split(/\s+/).length;
  if (words >= 4) return 28;
  if (words === 3) return 44;
  if (words === 2) return 58;
  return 72;
}

function mapRowToTrackedKeyword(row: any, fallbackUrl: string): TrackedKeywordItem {
  const pos = typeof row.position === "number" ? row.position : 18;
  return {
    id: row.id,
    brandId: row.brand_id,
    keyword: row.keyword,
    currentPosition: pos,
    previousPosition: pos,
    movement: 0,
    searchVolume: typeof row.search_volume === "number" ? row.search_volume : 480,
    difficulty: typeof row.difficulty === "number" ? row.difficulty : estimateDifficulty(row.keyword),
    intent: inferIntent(row.keyword),
    targetUrl: row.target_url || fallbackUrl,
    rankHistory: [pos + 3, pos + 2, pos + 1, pos + 1, pos, pos],
  };
}

export async function GET(req: NextRequest) {
  const instance = "/api/seo/keywords";
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const brandId = new URL(req.url).searchParams.get("brandId") || "";
    if (!UUID_REGEX.test(brandId)) {
      return NextResponse.json({ success: true, keywords: [] });
    }

    const supabaseAdmin = createAdminClient();
    const { data: brand } = await supabaseAdmin
      .from("brands")
      .select("id, website")
      .eq("id", brandId)
      .eq("workspace_id", workspace.id)
      .maybeSingle();

    if (!brand) {
      return forbiddenResponse("Access denied: Brand does not belong to this workspace", instance);
    }

    const { data: rows, error } = await supabaseAdmin
      .from("brand_keywords")
      .select("*")
      .eq("brand_id", brandId)
      .order("last_checked", { ascending: false });

    if (error) {
      return serverErrorResponse(`Failed to load keywords: ${error.message}`, instance);
    }

    const keywords = (rows || []).map((r) =>
      mapRowToTrackedKeyword(r, brand.website || "https://omnibrand-ten.vercel.app")
    );

    return NextResponse.json({ success: true, keywords });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to fetch keywords", instance);
  }
}

export async function POST(req: NextRequest) {
  const instance = "/api/seo/keywords";
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const parsed = CreateSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return badRequestResponse(parsed.error.errors[0]?.message || "Invalid payload", instance);
    }

    const { brandId, keyword, targetUrl } = parsed.data;
    if (!UUID_REGEX.test(brandId)) {
      return badRequestResponse("A database-backed brand UUID is required to save keywords.", instance);
    }

    const supabaseAdmin = createAdminClient();
    const { data: brand } = await supabaseAdmin
      .from("brands")
      .select("id, website")
      .eq("id", brandId)
      .eq("workspace_id", workspace.id)
      .maybeSingle();

    if (!brand) {
      return forbiddenResponse("Access denied: Brand does not belong to this workspace", instance);
    }

    const cleanKeyword = keyword.trim();
    const difficulty = estimateDifficulty(cleanKeyword);
    const searchVolume = Math.max(120, (5 - Math.min(4, cleanKeyword.split(/\s+/).length)) * 450);

    const { data: saved, error } = await supabaseAdmin
      .from("brand_keywords")
      .upsert(
        {
          brand_id: brandId,
          keyword: cleanKeyword,
          target_url: targetUrl?.trim() || brand.website || null,
          search_volume: searchVolume,
          difficulty,
          last_checked: new Date().toISOString(),
        },
        { onConflict: "brand_id,keyword" }
      )
      .select("*")
      .single();

    if (error || !saved) {
      return serverErrorResponse(error?.message || "Failed to save keyword", instance);
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "SEO_KEYWORD_ADDED",
      entityType: "BrandKeyword",
      entityId: saved.id,
      metadata: { brandId, keyword: cleanKeyword },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json(
      {
        success: true,
        keyword: mapRowToTrackedKeyword(saved, brand.website || "https://omnibrand-ten.vercel.app"),
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to add keyword", instance);
  }
}

export async function DELETE(req: NextRequest) {
  const instance = "/api/seo/keywords";
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }
    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";
    const brandId = searchParams.get("brandId") || "";

    if (!UUID_REGEX.test(id) || !UUID_REGEX.test(brandId)) {
      return badRequestResponse("Valid 'id' and 'brandId' UUIDs are required", instance);
    }

    const supabaseAdmin = createAdminClient();
    const { data: brand } = await supabaseAdmin
      .from("brands")
      .select("id")
      .eq("id", brandId)
      .eq("workspace_id", workspace.id)
      .maybeSingle();

    if (!brand) {
      return forbiddenResponse("Access denied: Brand does not belong to this workspace", instance);
    }

    const { error } = await supabaseAdmin
      .from("brand_keywords")
      .delete()
      .eq("id", id)
      .eq("brand_id", brandId);

    if (error) {
      return serverErrorResponse(error.message || "Failed to delete keyword", instance);
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to delete keyword", instance);
  }
}
