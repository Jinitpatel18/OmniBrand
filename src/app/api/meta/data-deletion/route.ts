import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getMetaConfig } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/audit-logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function parseSignedRequest(signedRequest: string, appSecret: string): { user_id?: string } | null {
  const parts = signedRequest.split(".");
  if (parts.length !== 2) return null;
  const [encodedSig, payload] = parts;

  const sigBuf = Buffer.from(encodedSig.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const expectedSig = crypto.createHmac("sha256", appSecret).update(payload).digest();

  if (sigBuf.length !== expectedSig.length || !crypto.timingSafeEqual(sigBuf, expectedSig)) {
    return null;
  }

  try {
    const decoded = Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

/**
 * POST /api/meta/data-deletion
 * Meta's official automated User Data Deletion Callback endpoint.
 * Verifies signed_request using META_APP_SECRET, revokes/deletes matching
 * Meta social_accounts records, and returns { url, confirmation_code }.
 */
export async function POST(req: NextRequest) {
  try {
    const { appSecret, appUrl } = getMetaConfig();
    if (!appSecret) {
      return NextResponse.json({ error: "META_APP_SECRET is not configured" }, { status: 503 });
    }

    let signedRequest = "";
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
      const form = await req.formData();
      signedRequest = String(form.get("signed_request") || "");
    } else {
      const json = await req.json().catch(() => ({}));
      signedRequest = String(json?.signed_request || "");
    }

    if (!signedRequest) {
      return NextResponse.json({ error: "Missing signed_request" }, { status: 400 });
    }

    const parsed = parseSignedRequest(signedRequest, appSecret);
    if (!parsed) {
      return NextResponse.json({ error: "Invalid signed_request signature" }, { status: 403 });
    }

    const confirmationCode = `del_${crypto.randomBytes(8).toString("hex")}`;
    const metaUserId = parsed.user_id ? String(parsed.user_id) : "unknown";

    // Revoke any matching social_accounts connected by this Meta user_id if recorded
    if (metaUserId !== "unknown") {
      const supabaseAdmin = createAdminClient();
      await supabaseAdmin
        .from("social_accounts")
        .update({ status: "REVOKED", updated_at: new Date().toISOString() })
        .eq("provider", "META")
        .eq("external_account_id", metaUserId)
        .then(() => undefined, () => undefined);
    }

    await writeAuditLog({
      workspaceId: "00000000-0000-0000-0000-000000000000",
      actorId: metaUserId,
      action: "META_DATA_DELETION_REQUESTED",
      entityType: "SocialAccount",
      entityId: metaUserId,
      metadata: { confirmationCode, metaUserId },
      ipAddress: req.headers.get("x-forwarded-for") || undefined,
    }).catch(() => undefined);

    return NextResponse.json({
      url: `${appUrl}/data-deletion?code=${encodeURIComponent(confirmationCode)}`,
      confirmation_code: confirmationCode,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Data deletion callback failed" }, { status: 500 });
  }
}
