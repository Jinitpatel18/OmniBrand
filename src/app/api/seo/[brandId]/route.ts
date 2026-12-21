import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace, UUID_REGEX } from "@/lib/db/tenant-resolver";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { brandId: string } }) {
  const { brandId } = params;
  const instance = `/api/seo/${brandId}`;
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    await requirePermission(context.userId, context.workspaceId, "analytics:read");

    if (!UUID_REGEX.test(brandId)) {
      return badRequestResponse("Invalid brandId format", instance);
    }

    // Tenant ownership check: verify brand belongs to caller's workspace
    const brand = await prisma.brand.findFirst({
      where: { id: brandId, workspace_id: workspace.id },
      select: { id: true },
    });
    if (!brand) {
      return forbiddenResponse("Access denied: Brand does not belong to this workspace", instance);
    }

    const [brandSeo, hreflangs, geoTargets, keywords] = await Promise.all([
      prisma.brandSeo.findUnique({ where: { brand_id: brandId } }),
      prisma.brandHreflang.findMany({ where: { brand_id: brandId } }),
      prisma.brandGeoTargeting.findMany({ where: { brand_id: brandId } }),
      prisma.brandKeyword.findMany({ where: { brand_id: brandId } }),
    ]);

    if (!brandSeo) {
      return NextResponse.json({ message: "SEO settings not found for this brand" }, { status: 404 });
    }

    return NextResponse.json({
      title: brandSeo.title,
      description: brandSeo.description,
      openGraphTitle: brandSeo.open_graph_title,
      openGraphDescription: brandSeo.open_graph_description,
      twitterCardTitle: brandSeo.twitter_card_title,
      twitterCardDescription: brandSeo.twitter_card_description,
      hreflang: hreflangs.reduce<Record<string, string>>((acc, item) => {
        acc[item.locale] = item.href;
        return acc;
      }, {}),
      geoTargeting: geoTargets.reduce<Record<string, string>>((acc, item) => {
        acc[item.country_code] = item.region || "";
        return acc;
      }, {}),
      keywords: keywords.map((k) => k.keyword),
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to fetch SEO settings", instance);
  }
}

export async function POST(req: NextRequest, { params }: { params: { brandId: string } }) {
  const { brandId } = params;
  const instance = `/api/seo/${brandId}`;
  try {
    const context = await resolveRequestContext(req);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    await requirePermission(context.userId, context.workspaceId, "workspace:manage");

    if (!UUID_REGEX.test(brandId)) {
      return badRequestResponse("Invalid brandId format", instance);
    }

    // Tenant ownership check: verify brand belongs to caller's workspace
    const brand = await prisma.brand.findFirst({
      where: { id: brandId, workspace_id: workspace.id },
      select: { id: true },
    });
    if (!brand) {
      return forbiddenResponse("Access denied: Brand does not belong to this workspace", instance);
    }

    const body = await req.json().catch(() => ({}));

    await prisma.brandSeo.upsert({
      where: { brand_id: brandId },
      update: {
        title: body.title,
        description: body.description,
        open_graph_title: body.openGraphTitle,
        open_graph_description: body.openGraphDescription,
        twitter_card_title: body.twitterCardTitle,
        twitter_card_description: body.twitterCardDescription,
      },
      create: {
        brand_id: brandId,
        title: body.title,
        description: body.description,
        open_graph_title: body.openGraphTitle,
        open_graph_description: body.openGraphDescription,
        twitter_card_title: body.twitterCardTitle,
        twitter_card_description: body.twitterCardDescription,
      },
    });

    if (body.hreflang && typeof body.hreflang === "object") {
      await prisma.brandHreflang.deleteMany({ where: { brand_id: brandId } });
      await prisma.brandHreflang.createMany({
        data: Object.entries(body.hreflang).map(([locale, href]) => ({
          brand_id: brandId,
          locale,
          href: String(href),
          hreflang: locale,
        })),
      });
    }

    if (body.geoTargeting && typeof body.geoTargeting === "object") {
      await prisma.brandGeoTargeting.deleteMany({ where: { brand_id: brandId } });
      await prisma.brandGeoTargeting.createMany({
        data: Object.entries(body.geoTargeting).map(([country_code, region]) => ({
          brand_id: brandId,
          country_code,
          region: region ? String(region) : null,
        })),
      });
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      organizationId: context.organizationId,
      action: "BRAND_SEO_UPDATED",
      entityType: "BrandSeo",
      entityId: brandId,
      metadata: { title: body.title },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to update SEO settings", instance);
  }
}
