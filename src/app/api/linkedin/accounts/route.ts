import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext } from "@/lib/context/request-context";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const context = await resolveRequestContext(req);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(context.workspaceId)) {
      return NextResponse.json({ success: true, accounts: [] });
    }
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin
      .from("social_accounts")
      .select("id, platform, external_account_id, page_id, page_name, username, status, token_expires_at, created_at, updated_at")
      .eq("workspace_id", context.workspaceId)
      .eq("provider", "LINKEDIN")
      .order("updated_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, accounts: data ?? [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to load LinkedIn accounts" }, { status: err?.statusCode ?? 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const context = await resolveRequestContext(req);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const supabaseAdmin = createAdminClient();
    await supabaseAdmin
      .from("social_accounts")
      .update({ status: "REVOKED", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("workspace_id", context.workspaceId);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Disconnect failed" }, { status: err?.statusCode ?? 400 });
  }
}
