import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { prisma } from "@/lib/db/prisma-tenant";
import { decryptSecret } from "@/lib/crypto/kms-encryption";
import { revokeUserToken } from "@/lib/meta/graph-client";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET — list connected Meta accounts for the workspace (tokens NEVER returned). */
export async function GET(req: NextRequest) {
  try {
    const context = await resolveRequestContext(req);
    const accounts = await prisma.socialAccount.findMany({
      where: { workspace_id: context.workspaceId, provider: "META" },
      orderBy: { created_at: "asc" },
      select: {
        id: true,
        platform: true,
        external_account_id: true,
        page_id: true,
        page_name: true,
        username: true,
        status: true,
        token_expires_at: true,
        scopes: true,
        created_at: true,
        updated_at: true,
      },
    });
    return NextResponse.json({ success: true, accounts });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Failed to list accounts" }, { status: error?.statusCode ?? 400 });
  }
}

/** DELETE ?id=<socialAccountId> — revoke at Meta (best-effort) and wipe the stored token. */
export async function DELETE(req: NextRequest) {
  try {
    const context = await resolveRequestContext(req);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Query param 'id' is required" }, { status: 400 });

    const account = await prisma.socialAccount.findFirst({
      where: { id, workspace_id: context.workspaceId, provider: "META" },
    });
    if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });

    // Best-effort token revocation; only user tokens can revoke permissions.
    try {
      const token = decryptSecret(account.access_token_encrypted).plaintext;
      if (account.platform === "INSTAGRAM") await revokeUserToken(token);
    } catch {
      /* token already unreadable — still wipe the row below */
    }

    await prisma.socialAccount.update({
      where: { id: account.id },
      data: { status: "REVOKED", access_token_encrypted: "revoked", updated_at: new Date() },
    });

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "META_ACCOUNT_DISCONNECTED",
      entityType: "SocialAccount",
      entityId: account.id,
      metadata: { platform: account.platform, external_account_id: account.external_account_id },
    }).catch(() => undefined);

    return NextResponse.json({ success: true, disconnected: account.platform });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Failed to disconnect account" }, { status: error?.statusCode ?? 400 });
  }
}
