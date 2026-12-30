import { NextRequest, NextResponse } from "next/server";
import { verifySessionTokenEdge, SESSION_COOKIE_NAME } from "@/lib/auth/edge-session";

// Public route prefixes that do not require workspace header.
// NOTE: /api/tests/run was removed (F-02) — it must require auth and is
// disabled entirely in production. Meta OAuth callback + webhook are
// public because they are browser redirects / server-to-server calls
// that carry their own cryptographic verification (state HMAC and
// X-Hub-Signature-256 respectively).
const PUBLIC_API_PREFIXES = [
  "/api/auth",
  "/api/health",
  "/api/webhooks",
  "/api/meta/callback",
  "/api/meta/webhook",
  "/api/meta/data-deletion",
  "/api/linkedin/callback",
  "/api/youtube/callback",
  "/api/seo/google/callback",
];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Only apply strict API enforcement to /api routes
  if (!pathname.startsWith("/api")) {
    // Step 1 SEO: authenticated app screens must never be indexed.
    // robots.txt already disallows crawling them; this header is the
    // second lock (covers shared/linked URLs). The public landing
    // ("/") stays indexable and gets no such header.
    const res = NextResponse.next();
    const PUBLIC_INDEXABLE = new Set(["/", "/privacy-policy", "/terms", "/data-deletion"]);
    if (!PUBLIC_INDEXABLE.has(pathname)) {
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return res;
  }

  // Allow public endpoints
  if (PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  // 1. Session verification via session cookie or Authorization header (Edge-compatible Web Crypto)
  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authHeader = req.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.substring(7) : null;
  const tokenToVerify = sessionCookie || bearerToken;

  let session = tokenToVerify ? await verifySessionTokenEdge(tokenToVerify) : null;

  // 2. Workspace scoping header verification
  const headerWorkspaceId = req.headers.get("x-workspace-id");
  const queryWorkspaceId = req.nextUrl.searchParams.get("workspaceId");
  let targetWorkspaceId = headerWorkspaceId || queryWorkspaceId || session?.workspaceId;

  // Fallback for dev environment if not signed in
  if (!session && process.env.NODE_ENV !== "production") {
    targetWorkspaceId = targetWorkspaceId || "ws-prod-01";
    session = {
      userId: "usr-admin-01",
      email: "alex.chen@omnibrand.io",
      name: "Alex Chen",
      organizationId: "org-apex-holding",
      workspaceId: targetWorkspaceId,
      role: "OWNER",
      issuedAt: Math.floor(Date.now() / 1000),
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    };
  }

  if (!session) {
    return NextResponse.json(
      {
        error: "Unauthorized",
        message: "Authentication required. Please provide a valid session cookie or Bearer token.",
      },
      { status: 401 }
    );
  }

  if (!targetWorkspaceId) {
    return NextResponse.json(
      {
        error: "Missing Workspace Scope",
        message: "Every database query and API mutation must be scoped by workspaceId. Please provide 'x-workspace-id' header.",
      },
      { status: 403 }
    );
  }

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // If the client sent a stale non-UUID mock workspaceId (e.g. "ws-7911" from
  // cached localStorage) while authenticated to a real UUID workspace, fall back
  // to the verified session workspace instead of failing with 403.
  if (session.workspaceId && UUID_RE.test(session.workspaceId) && targetWorkspaceId && !UUID_RE.test(targetWorkspaceId)) {
    targetWorkspaceId = session.workspaceId;
  }

  // Prevent cross-tenant impersonation: session workspace must match target workspace
  if (session.workspaceId && targetWorkspaceId !== session.workspaceId) {
    return NextResponse.json(
      {
        error: "Cross-Tenant Access Forbidden",
        message: `User session belongs to '${session.workspaceId}', cannot access '${targetWorkspaceId}'.`,
      },
      { status: 403 }
    );
  }

  // Inject verified tenant identity headers and correlation ID for downstream Route Handlers
  const correlationId =
    req.headers.get("x-correlation-id") ||
    req.headers.get("x-trace-id") ||
    `trace-${crypto.randomUUID()}`;

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-user-id", session.userId);
  requestHeaders.set("x-workspace-id", targetWorkspaceId);
  // P0: never fabricate a tenant — only forward a real session org.
  if (session.organizationId) requestHeaders.set("x-organization-id", session.organizationId);
  requestHeaders.set("x-user-role", session.role);
  requestHeaders.set("x-correlation-id", correlationId);

  const res = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  res.headers.set("x-correlation-id", correlationId);
  return res;
}

export const config = {
  matcher: [
    "/api/:path*",
    // Page routes (for the X-Robots-Tag noindex header above) — exclude
    // static assets and generated SEO files that must stay crawlable.
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|favicon.svg|manifest.webmanifest|sitemap.xml|robots.txt|opengraph-image|twitter-image).*)",
  ],
};
