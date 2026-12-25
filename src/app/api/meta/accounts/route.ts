import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto/kms-encryption";
import { revokeUserToken } from "@/lib/meta/graph-client";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET — list connected Meta accounts for the workspace (tokens NEVER returned). */
export async function GET(req: NextRequest) {
  try {
    const context = await resolveRequestContext(req);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(context.workspaceId)) {
      return NextResponse.json({ success: true, accounts: [] });
    }
    const supabaseAdmin = createAdminClient();
    const { data: accounts, error } = await supabaseAdmin
      .from("social_accounts")
      .select("id, platform, external_account_id, page_id, page_name, username, status, token_expires_at, scopes, created_at, updated_at")
      .eq("workspace_id", context.workspaceId)
      .eq("provider", "META")
      .order("created_at", { ascending: true });

    if (error) {
      throw new Error(error.message);
    }
    return NextResponse.json({ success: true, accounts: accounts || [] });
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

    const supabaseAdmin = createAdminClient();
    const { data: account } = await supabaseAdmin
      .from("social_accounts")
      .select("*")
      .eq("id", id)
      .eq("workspace_id", context.workspaceId)
      .eq("provider", "META")
      .maybeSingle();

    if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });

    // Best-effort token revocation; only user tokens can revoke permissions.
    try {
      const token = decryptSecret(account.access_token_encrypted).plaintext;
      if (account.platform === "INSTAGRAM") await revokeUserToken(token);
    } catch {
      /* token already unreadable — still wipe the row below */
    }

    await supabaseAdmin
      .from("social_accounts")
      .update({ status: "REVOKED", access_token_encrypted: "revoked", updated_at: new Date().toISOString() })
      .eq("id", account.id);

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
