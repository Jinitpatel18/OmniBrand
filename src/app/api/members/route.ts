import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_REGEX } from "@/lib/db/tenant-resolver";
import { MOCK_MEMBERSHIPS, MOCK_USERS } from "@/lib/mock-data/tenancy";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError, MemberRole } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  problemResponse,
  unauthorizedResponse,
  forbiddenResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ROLE_RANK: Record<MemberRole, number> = {
  OWNER: 6,
  ADMIN: 5,
  MANAGER: 4,
  CREATOR: 3,
  ANALYST: 2,
  VIEWER: 1,
};

const InviteMemberSchema = z.object({
  email: z.string().email("Valid email address is required"),
  role: z.enum(["OWNER", "ADMIN", "MANAGER", "CREATOR", "ANALYST", "VIEWER"]),
});

export async function GET(request: NextRequest) {
  const instance = "/api/members";
  try {
    const context = await resolveRequestContext(request);
    await requirePermission(context.userId, context.workspaceId, "crm:read");

    if (UUID_REGEX.test(context.workspaceId)) {
      const supabaseAdmin = createAdminClient();
      const { data: dbMembers, error } = await supabaseAdmin
        .from("memberships")
        .select("*")
        .eq("workspace_id", context.workspaceId)
        .order("created_at", { ascending: false });

      if (!error && dbMembers) {
        return NextResponse.json({
          workspaceId: context.workspaceId,
          memberships: dbMembers,
          count: dbMembers.length,
        });
      }
    }

    // Fallback for non-UUID dev/test fixtures
    const members = MOCK_MEMBERSHIPS.filter(
      (m) => m.workspaceId === context.workspaceId
    );

    return NextResponse.json({
      workspaceId: context.workspaceId,
      memberships: members,
      count: members.length,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err.message || "Failed to retrieve members", instance);
  }
}

export async function POST(request: NextRequest) {
  const instance = "/api/members";
  try {
    const context = await resolveRequestContext(request);

    // 1. RBAC check: caller must have 'members:invite' authority
    await requirePermission(context.userId, context.workspaceId, "members:invite");

    // 2. Validate invite payload
    const body = await request.json().catch(() => ({}));
    const parseResult = InviteMemberSchema.safeParse(body);
    if (!parseResult.success) {
      return badRequestResponse(parseResult.error.errors[0]?.message || "Invalid invite payload", instance);
    }

    const { email, role } = parseResult.data;

    // 3. Security Guard: Prevent Privilege Escalation
    // A user cannot grant a role equal to or higher than their own (unless OWNER)
    const callerRank = ROLE_RANK[context.role] || 1;
    const targetRank = ROLE_RANK[role] || 1;

    if (context.role !== "OWNER" && targetRank >= callerRank) {
      return forbiddenResponse(
        `Privilege Escalation Blocked: Role '${context.role}' cannot invite or assign role '${role}'.`,
        instance
      );
    }

    const newUserId = UUID_REGEX.test(context.workspaceId) ? crypto.randomUUID() : `usr-${Date.now()}`;
    const newUser = {
      id: newUserId,
      email,
      name: email.split("@")[0],
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${email}`,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const newMembership = {
      id: UUID_REGEX.test(context.workspaceId) ? crypto.randomUUID() : `mem-${Date.now()}`,
      userId: newUserId,
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      role,
      user: newUser,
      createdAt: new Date().toISOString(),
    };

    if (UUID_REGEX.test(context.workspaceId) && UUID_REGEX.test(context.organizationId)) {
      const supabaseAdmin = createAdminClient();
      const { error: dbErr } = await supabaseAdmin.from("memberships").insert({
        id: newMembership.id,
        user_id: newUserId,
        organization_id: context.organizationId,
        workspace_id: context.workspaceId,
        role,
      });
      if (dbErr) {
        return serverErrorResponse(`Failed to persist membership: ${dbErr.message}`, instance);
      }
    } else {
      MOCK_USERS.push(newUser);
      MOCK_MEMBERSHIPS.push(newMembership as any);
    }

    // 4. Mandatory Audit Log
    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      organizationId: context.organizationId,
      action: "MEMBER_INVITED",
      entityType: "Membership",
      entityId: newMembership.id,
      metadata: { invitedEmail: email, assignedRole: role },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json(
      {
        success: true,
        membership: newMembership,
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
    return serverErrorResponse(err.message || "Failed to invite member", instance);
  }
}
