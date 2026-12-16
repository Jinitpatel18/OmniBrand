import { NextRequest, NextResponse } from "next/server";
import { getMetaConfig } from "@/lib/env";
import { verifyMetaWebhookSignature } from "@/lib/meta/graph-client";
import { prisma } from "@/lib/db/prisma-tenant";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Meta Webhooks (public — verified by hub token + X-Hub-Signature-256).
 * Configure in the Meta app: Webhooks → Facebook/Instagram → Callback URL
 *   https://YOUR-DOMAIN/api/meta/webhook
 * Verify token = META_WEBHOOK_VERIFY_TOKEN; subscribe to fields such as
 *   `feed` (FB Page) and `statuses`/`media` (Instagram).
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");
  const expected = getMetaConfig().webhookVerifyToken;

  if (mode === "subscribe" && expected && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  if (!verifyMetaWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody || "{}");
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Minimal, safe handling: record token-lifecycle events (reauth_required)
  // and mark accounts EXPIRED so the UI prompts a reconnect.
  const changes: any[] = payload?.entry ?? [];
  for (const entry of changes) {
    const changesForEntry: any[] = entry?.changes ?? [];
    for (const change of changesForEntry) {
      const field = change?.field as string | undefined;
      const value = change?.value ?? {};
      const pageId: string | undefined = entry?.id;
      if (field === "reauth_required" || value?.auth_type === "reauth_required") {
        const ids = [pageId, ...(Array.isArray(value?.instagram_account_ids) ? value.instagram_account_ids : [])].filter(Boolean) as string[];
        if (ids.length > 0) {
          await prisma.socialAccount
            .updateMany({
              where: { OR: [{ external_account_id: { in: ids } }, { page_id: { in: ids } }] },
              data: { status: "EXPIRED", updated_at: new Date() },
            })
            .catch(() => undefined);
        }
      }
      // Other fields (feed/media statuses) are acknowledged; rich ingestion
      // (comments, insights) belongs to Phase 2 analytics work.
    }
  }

  return NextResponse.json({ received: true });
}
