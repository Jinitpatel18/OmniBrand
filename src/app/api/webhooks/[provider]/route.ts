import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookRequest } from "@/lib/webhook/signature";
import { publishingQueue } from "@/lib/queue/publishing-queue";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  problemResponse,
  unauthorizedResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PROVIDER_SIGNATURE_HEADERS: Record<string, string> = {
  ayrshare: "x-ayrshare-signature",
  meta: "x-hub-signature-256",
  smscloud: "x-smscloud-signature",
};

/**
 * Meta Webhook Registration & Verification (GET)
 * Meta Graph API sends a GET request with hub.mode, hub.verify_token, and hub.challenge
 * during webhook endpoint subscription.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { provider: string } }
) {
  const provider = params.provider.toLowerCase();

  if (provider === "meta") {
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("hub.mode");
    const token = searchParams.get("hub.verify_token");
    const challenge = searchParams.get("hub.challenge");

    const expectedToken =
      process.env.META_WEBHOOK_VERIFY_TOKEN ||
      process.env.META_VERIFY_TOKEN ||
      process.env.WEBHOOK_SHARED_SECRET ||
      (process.env.NODE_ENV !== "production" ? "omnibrand_webhook_shared_secret_2026" : "");

    if (expectedToken && mode === "subscribe" && token === expectedToken) {
      return new Response(challenge || "", {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return new Response("Forbidden: Verification token mismatch", { status: 403 });
  }

  return NextResponse.json({
    service: `${provider}-webhook-gateway`,
    status: "HEALTHY",
    timestamp: new Date().toISOString(),
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: { provider: string } }
) {
  const instance = `/api/webhooks/${params.provider}`;
  try {
    const provider = params.provider.toLowerCase() as "ayrshare" | "meta" | "smscloud";
    if (!["ayrshare", "meta", "smscloud"].includes(provider)) {
      return badRequestResponse(`Unsupported webhook provider: ${params.provider}`, instance);
    }

    const rawBody = await req.text();
    const expectedHeaderName = PROVIDER_SIGNATURE_HEADERS[provider];
    const signature = req.headers.get(expectedHeaderName);
    const timestamp = req.headers.get("x-webhook-timestamp");

    // Enterprise Security: Check for explicit development test bypass header (strictly disabled in production)
    const isDev = process.env.NODE_ENV !== "production";
    const isExplicitDevBypass =
      isDev && req.headers.get("x-dev-test-bypass") === "omnibrand-dev-sandbox";

    if (!signature && !isExplicitDevBypass) {
      return unauthorizedResponse(
        `Webhook verification failed: Missing required signature header '${expectedHeaderName}'`,
        instance
      );
    }

    if (!isExplicitDevBypass) {
      const verification = verifyWebhookRequest(provider, rawBody, signature, timestamp);
      if (!verification.isValid) {
        return unauthorizedResponse(
          `Cryptographic webhook verification failed: ${verification.reason || "Invalid HMAC signature"}`,
          instance
        );
      }
    } else {
      console.warn(`[SECURITY WARNING] Webhook processed under local dev bypass for provider '${provider}'`);
    }

    let payload: any = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      payload = { raw: rawBody };
    }

    // P0: never attribute an unattributed webhook to a demo workspace
    // in production — require the workspace to be identified.
    const workspaceId =
      req.headers.get("x-workspace-id") || payload.workspaceId ||
      (process.env.NODE_ENV !== "production" ? "ws-prod-01" : "");
    if (!workspaceId) {
      return NextResponse.json(
        { error: "Webhook payload does not identify a workspace." },
        { status: 400 },
      );
    }

    const job = publishingQueue.enqueue("webhook-ingest", workspaceId, {
      provider,
      payload,
      receivedAt: Date.now(),
    });

    await writeAuditLog({
      workspaceId,
      actorId: `webhook:${provider}`,
      action: "WEBHOOK_EVENT_INGESTED",
      entityType: "WebhookEvent",
      entityId: job.id,
      metadata: {
        provider,
        eventType: payload.event || payload.type || "GENERIC",
        verified: !isExplicitDevBypass,
      },
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return NextResponse.json(
      {
        success: true,
        jobId: job.id,
        status: "INGESTED",
        message: `Webhook successfully verified and enqueued for ${provider}.`,
      },
      { status: 202 }
    );
  } catch (error: any) {
    console.error("[WEBHOOK_INGEST_ERROR]", error);
    return serverErrorResponse(error.message || "Failed to process incoming webhook", instance);
  }
}
