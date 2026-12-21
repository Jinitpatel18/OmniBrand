/**
 * Tenant resolution & provisioning — single source of truth (P0 fix, 2026-12-16).
 *
 * Previously signin/callback invented ``org-<uid8>`` / ``ws-<uid8>``
 * (or a shared "org-apex-holding"/"ws-prod-01") session tenant IDs
 * without ever consulting the `memberships` table. That meant the
 * session could point at workspaces that don't exist in the DB (and
 * could never satisfy UUID foreign keys), or at a shared demo tenant.
 *
 * Now every auth entry point resolves the tenant the same way:
 *   1. Look up the user's row in `memberships` (user_id → org/ws/role).
 *   2. If none exists, provision org + workspace + OWNER membership +
 *      starter brand, checking every insert's error.
 * Provisioning is fail-closed: on any error it cleans up what it
 * created and throws — callers must NOT issue a session on failure
 * (no more "ghost users" with granted sessions but no DB rows).
 */

const VALID_ROLES = new Set(["OWNER", "ADMIN", "MANAGER", "CREATOR", "ANALYST", "VIEWER"]);

export type SessionRole = "OWNER" | "ADMIN" | "MANAGER" | "CREATOR" | "ANALYST" | "VIEWER";

export interface ResolvedTenant {
  organizationId: string;
  workspaceId: string;
  role: SessionRole;
}

export class TenantProvisioningError extends Error {
  statusCode = 500;
  constructor(message: string) {
    super(message);
    this.name = "TenantProvisioningError";
  }
}

/** Read-only: tenant from the memberships table, or null. Throws on DB error. */
export async function resolveTenantFromMemberships(
  // Structural admin client (Supabase service-role) — intentionally untyped here.
  admin: any,
  userId: string,
): Promise<ResolvedTenant | null> {
  const { data, error } = await admin
    .from("memberships")
    .select("organization_id, workspace_id, role")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw new TenantProvisioningError(`Membership lookup failed: ${error.message}`);
  if (!data?.organization_id || !data?.workspace_id) return null;

  const role = VALID_ROLES.has(data.role) ? (data.role as SessionRole) : "VIEWER";
  return { organizationId: data.organization_id, workspaceId: data.workspace_id, role };
}

function slugify(raw: string, fallback: string): string {
  const s = raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
  return s || fallback;
}

/**
 * Provisions org + workspace + OWNER membership (+ starter brand/kit).
 * Throws TenantProvisioningError after best-effort cleanup on failure.
 */
export async function provisionTenantForUser(
  // Structural admin client (Supabase service-role) — intentionally untyped here.
  admin: any,
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } ,
  opts: { name?: string | null; companyName?: string | null; avatarUrl?: string | null } = {},
): Promise<ResolvedTenant> {
  const displayName = opts.name || (user.user_metadata?.name as string) || user.email?.split("@")[0] || "Workspace Owner";
  const orgName = opts.companyName || (user.user_metadata?.companyName as string) || `${displayName} Holdings`;
  const baseSlug = slugify(orgName, "workspace");
  const suffix = user.id.replace(/-/g, "").slice(0, 8);
  const orgSlug = `${baseSlug}-${suffix}`;
  const wsSlug = `${baseSlug}-ws-${suffix}`;

  let createdOrgId: string | null = null;
  let createdWsId: string | null = null;

  const cleanup = async () => {
    try { if (createdWsId) await admin.from("workspaces").delete().eq("id", createdWsId); } catch { /* best effort */ }
    try { if (createdOrgId) await admin.from("organizations").delete().eq("id", createdOrgId); } catch { /* best effort */ }
  };

  try {
    const { data: orgData, error: orgErr } = await admin
      .from("organizations")
      .insert({ name: orgName, slug: orgSlug, plan: "ENTERPRISE" })
      .select("id")
      .single();
    if (orgErr || !orgData?.id) throw new TenantProvisioningError(`Organisation provisioning failed: ${orgErr?.message ?? "no row returned"}`);
    createdOrgId = orgData.id;

    const { data: wsData, error: wsErr } = await admin
      .from("workspaces")
      .insert({ organization_id: createdOrgId, name: "Main Marketing HQ", slug: wsSlug, timezone: "UTC" })
      .select("id")
      .single();
    if (wsErr || !wsData?.id) throw new TenantProvisioningError(`Workspace provisioning failed: ${wsErr?.message ?? "no row returned"}`);
    createdWsId = wsData.id;

    const { error: memberErr } = await admin.from("memberships").insert({
      user_id: user.id,
      organization_id: createdOrgId,
      workspace_id: createdWsId,
      role: "OWNER",
    });
    if (memberErr) throw new TenantProvisioningError(`OWNER membership provisioning failed: ${memberErr.message}`);

    // Starter brand + brand kit (separate tables — `primary_color` belongs to brand_kits).
    const { data: brandData, error: brandErr } = await admin
      .from("brands")
      .insert({ workspace_id: createdWsId, name: `${displayName} Studio`, slug: `${baseSlug}-studio-${suffix}`, industry: "Technology" })
      .select("id")
      .single();
    if (brandErr || !brandData?.id) throw new TenantProvisioningError(`Starter brand provisioning failed: ${brandErr?.message ?? "no row returned"}`);

    const { error: kitErr } = await admin.from("brand_kits").insert({
      brand_id: brandData.id,
      primary_color: "#3B82F6",
      secondary_color: "#0F172A",
      accent_color: "#F43F5E",
      tone_keywords: ["Modern", "Professional", "Visionary"],
    });
    if (kitErr) throw new TenantProvisioningError(`Brand kit provisioning failed: ${kitErr.message}`);

    if (!createdOrgId || !createdWsId) throw new TenantProvisioningError("Tenant provisioning incomplete");
    return { organizationId: createdOrgId, workspaceId: createdWsId, role: "OWNER" };
  } catch (err) {
    await cleanup();
    if (err instanceof TenantProvisioningError) throw err;
    throw new TenantProvisioningError(err instanceof Error ? err.message : "Tenant provisioning failed");
  }
}

/**
 * Memberships-first resolution used by signin/signup/callback/me.
 * Provisions only when `provisionIfMissing` is true (signup + legacy
 * signin migration); read paths (/me) pass false.
 */
export async function resolveOrProvisionTenant(
  // Structural admin client (Supabase service-role) — intentionally untyped here.
  admin: any,
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> },
  opts: { name?: string | null; companyName?: string | null; provisionIfMissing?: boolean } = {},
): Promise<ResolvedTenant | null> {
  const existing = await resolveTenantFromMemberships(admin, user.id);
  if (existing) return existing;
  if (opts.provisionIfMissing === false) return null;
  return provisionTenantForUser(admin, user, opts);
}
