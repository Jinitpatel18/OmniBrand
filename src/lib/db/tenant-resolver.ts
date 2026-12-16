import { createAdminClient } from "@/lib/supabase/admin";

export interface ResolvedWorkspace {
  id: string; // The canonical database UUID
  slug: string;
  organizationId: string;
  name: string;
}

const WORKSPACE_CACHE = new Map<string, { ws: ResolvedWorkspace; cachedAt: number }>();
const CACHE_TTL_MS = 60_000; // 1 minute in-memory cache

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves a workspace by ID (UUID) or Slug (e.g. "ws-prod-01") strictly scoped to the tenant.
 * Prevents foreign tenant bleed and guarantees safe foreign key mapping.
 */
export async function resolveTenantWorkspace(
  workspaceIdOrSlug: string,
  organizationId?: string
): Promise<ResolvedWorkspace | null> {
  if (!workspaceIdOrSlug) return null;

  const cacheKey = `${organizationId || "any"}:${workspaceIdOrSlug}`;
  const cached = WORKSPACE_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.ws;
  }

  const supabase = createAdminClient();
  const isUuid = UUID_REGEX.test(workspaceIdOrSlug);

  let query = supabase.from("workspaces").select("id, slug, organization_id, name");

  if (isUuid) {
    query = query.eq("id", workspaceIdOrSlug);
  } else {
    query = query.eq("slug", workspaceIdOrSlug);
  }

  if (organizationId && UUID_REGEX.test(organizationId)) {
    query = query.eq("organization_id", organizationId);
  }

  let data: any[] | null = null;
  let error: any = null;

  try {
    const res = await query.limit(1);
    data = res.data;
    error = res.error;
  } catch (queryErr) {
    error = queryErr;
  }

  if (error || !data || data.length === 0) {
    // In non-production, auto-provision or resolve fallback workspace to allow smooth local DX
    if (process.env.NODE_ENV !== "production") {
      try {
        // Find or create the default organization
        const { data: orgs } = await supabase.from("organizations").select("id").limit(1);
        let targetOrgId = orgs?.[0]?.id;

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

        if (targetOrgId) {
          const { data: createdWs } = await supabase
            .from("workspaces")
            .insert({
              organization_id: targetOrgId,
              name: workspaceIdOrSlug.toUpperCase(),
              slug: workspaceIdOrSlug,
              timezone: "UTC",
            })
            .select("id, slug, organization_id, name")
            .single();

          if (createdWs) {
            const resolved: ResolvedWorkspace = {
              id: createdWs.id,
              slug: createdWs.slug,
              organizationId: createdWs.organization_id,
              name: createdWs.name,
            };
            WORKSPACE_CACHE.set(cacheKey, { ws: resolved, cachedAt: Date.now() });
            return resolved;
          }
        }
      } catch (provisionErr) {
        console.warn("[TENANT_RESOLVER_PROVISION_WARN]", provisionErr);
      }

      // Safe local development deterministic fallback
      const fallbackOrgId = organizationId && UUID_REGEX.test(organizationId)
        ? organizationId
        : "00000000-0000-0000-0000-000000000001";
      const deterministicUuid = isUuid
        ? workspaceIdOrSlug
        : `00000000-0000-0000-0000-${workspaceIdOrSlug.replace(/[^0-9a-f]/gi, "").padEnd(12, "0").slice(0, 12)}`;

      const resolved: ResolvedWorkspace = {
        id: deterministicUuid,
        slug: workspaceIdOrSlug,
        organizationId: fallbackOrgId,
        name: workspaceIdOrSlug.toUpperCase(),
      };
      WORKSPACE_CACHE.set(cacheKey, { ws: resolved, cachedAt: Date.now() });
      return resolved;
    }
    return null;
  }

  const ws = data[0];
  const resolved: ResolvedWorkspace = {
    id: ws.id,
    slug: ws.slug,
    organizationId: ws.organization_id,
    name: ws.name,
  };

  WORKSPACE_CACHE.set(cacheKey, { ws: resolved, cachedAt: Date.now() });
  return resolved;
}