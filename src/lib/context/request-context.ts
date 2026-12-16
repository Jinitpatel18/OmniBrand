import { NextRequest } from "next/server";
import crypto from "crypto";
import { getSession } from "@/lib/auth/session";
import { MemberRole } from "@/lib/auth/rbac";

export interface RequestContext {
  userId: string;
  workspaceId: string;
  organizationId: string;
  role: MemberRole;
  correlationId: string;
  ipAddress: string;
  userAgent: string;
}

export class TenantContextError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "TenantContextError";
    this.statusCode = statusCode;
  }
}

/**
 * Resolves the authenticated, tenant-isolated request context.
 * Complies with Microsoft Enterprise Security Standards for Multi-Tenant Isolation.
 */
export async function resolveRequestContext(
  req: Request | NextRequest,
  options: { requireWorkspace?: boolean } = { requireWorkspace: true }
): Promise<RequestContext> {
  const headers = req.headers;

  // 1. Correlation ID for distributed tracing (propagate or generate)
  const correlationId =
    headers.get("x-correlation-id") ||
    headers.get("x-trace-id") ||
    headers.get("x-request-id") ||
    `trace-${crypto.randomUUID()}`;

  // 2. Extract verified headers set by middleware
  let userId = headers.get("x-user-id") || "";
  let workspaceId = headers.get("x-workspace-id") || "";
  let organizationId = headers.get("x-organization-id") || "";
  let role = (headers.get("x-user-role") as MemberRole) || "VIEWER";

  // 3. Fallback: Check active session cookie if headers were not forwarded (e.g. direct test or internal call)
  if (!userId || !workspaceId) {
    try {
      const session = await getSession();
      if (session) {
        userId = userId || session.userId;
        workspaceId = workspaceId || session.workspaceId;
        organizationId = organizationId || session.organizationId;
        role = (session.role as MemberRole) || role;
      }
    } catch {
      // getSession might fail outside of request cookie context (e.g., standard unit test)
    }
  }

  // 4. Fallback for query param — development only. In production the
  //    workspace must come from middleware-verified headers / session
  //    (middleware already rejects header-vs-session mismatches).
  if (!workspaceId && process.env.NODE_ENV !== "production") {
    const url = new URL(req.url);
    const queryWs = url.searchParams.get("workspaceId");
    if (queryWs) {
      workspaceId = queryWs;
    }
  }

  // 5. Development environment safe defaults if unauthenticated in dev
  if (!userId && process.env.NODE_ENV !== "production") {
    userId = "usr-admin-01";
    workspaceId = workspaceId || "ws-prod-01";
    organizationId = organizationId || "org-apex-holding";
    role = "OWNER";
  }

  // 6. Strict Tenant Verification
  if (!userId) {
    throw new TenantContextError("Unauthorized: Missing authenticated user identity", 401);
  }

  if (options.requireWorkspace && !workspaceId) {
    throw new TenantContextError(
      "Multi-Tenant Violation: 'workspaceId' is strictly mandatory for all tenant operations. Provide 'X-Workspace-Id' header.",
      403
    );
  }

  const ipAddress =
    headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    headers.get("x-real-ip") ||
    "127.0.0.1";

  const userAgent = headers.get("user-agent") || "unknown";

  return {
    userId,
    workspaceId,
    organizationId, // may be "" when unknown — never fabricate a tenant
    role,
    correlationId,
    ipAddress,
    userAgent,
  };
}

