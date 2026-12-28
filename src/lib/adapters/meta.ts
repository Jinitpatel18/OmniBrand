import {
  IntegrationAdapter,
  AdapterCapability,
  PublishPayload,
  PublishResult,
  AnalyticsParams,
  AnalyticsResult,
  WebhookResult,
} from "./base-adapter";
import { publishViaMeta } from "@/lib/meta/publisher";
import { getCircuitBreaker } from "@/lib/resilience/circuit-breaker";

/**
 * Direct Meta Graph API adapter (Facebook Pages + Instagram).
 * Requires payload.metadata.workspaceId (set by the publishing queue)
 * to locate the workspace's connected account + encrypted token.
 *
 * Development sandbox: when NODE_ENV !== "production" and NO workspaceId
 * is supplied (unit tests / local composer simulation), publish returns
 * an explicitly-labelled sandbox result. In production, or whenever a
 * workspace is given, it publishes for real or fails with a clear error —
 * it never fabricates a published URL.
 */
export class MetaAdapter implements IntegrationAdapter {
  id: string;
  name: string;
  provider: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  capabilities: AdapterCapability[] = ["PUBLISH", "READ", "WEBHOOK", "ANALYTICS"];

  private circuitBreaker: ReturnType<typeof getCircuitBreaker>;

  constructor(platform: "FACEBOOK" | "INSTAGRAM") {
    this.platform = platform;
    this.circuitBreaker = getCircuitBreaker(`META_${platform}`, {
      failureThreshold: 5,
      cooldownPeriodMs: 30_000,
      timeoutMs: 45_000,
    });
    this.id = `adapter-meta-${platform.toLowerCase()}`;
    this.name = `Meta Graph API (${platform === "FACEBOOK" ? "Facebook Pages" : "Instagram"})`;
    this.provider = platform;
  }

  async connect(credentials: Record<string, string>) {
    // Real connection happens via OAuth (/api/meta/connect); this guard
    // exists for adapter-contract compatibility.
    if (!credentials.workspaceId) {
      return { success: false, error: "Meta connect requires the OAuth flow at /api/meta/connect" };
    }
    return { success: true, accountId: `meta_${this.platform.toLowerCase()}` };
  }

  async disconnect(_accountId: string) {
    return true; // actual revocation: DELETE /api/meta/accounts?id=…
  }

  async publish(payload: PublishPayload): Promise<PublishResult> {
    const workspaceId = payload.metadata?.workspaceId as string | undefined;

    if (!workspaceId) {
      if (process.env.NODE_ENV !== "production") {
        return {
          success: true,
          postId: `sandbox_meta_${this.platform.toLowerCase()}_${Date.now()}`,
          externalUrl: "sandbox://no-workspace-supplied",
          publishedAt: new Date().toISOString(),
          rawResponse: { sandbox: true, reason: "No workspaceId in publish metadata (local simulation)" },
        };
      }
      return {
        success: false,
        errorCode: "ERR_AUTH_EXPIRED",
        errorMessage: "Missing workspaceId in publish metadata; cannot locate connected Meta account",
      };
    }

    const targetAccountIds = payload.metadata?.targetAccountIds as Record<string, string> | undefined;

    return this.circuitBreaker.execute(async () => {
      const result = await publishViaMeta({
        workspaceId,
        platform: this.platform,
        caption: payload.content,
        mediaUrls: payload.mediaUrls,
        socialAccountId: targetAccountIds?.[this.platform],
      });
      if (!result.success) {
        return { success: false, errorCode: result.errorCode, errorMessage: result.errorMessage };
      }
      return {
        success: true,
        postId: result.postId,
        externalUrl: result.externalUrl,
        publishedAt: new Date().toISOString(),
        rawResponse: { provider: "META_GRAPH_API" },
      };
    });
  }

  async fetchAnalytics(_params: AnalyticsParams): Promise<AnalyticsResult> {
    // Insights API wiring is Phase-2 work; return zeros rather than
    // fabricated numbers so the UI does not present fake metrics.
    return { impressions: 0, clicks: 0, spend: 0, conversions: 0, revenue: 0 };
  }

  async handleWebhook(rawBody: string, _headers: Record<string, string>): Promise<WebhookResult> {
    const data = JSON.parse(rawBody || "{}");
    return { handled: true, event: `${this.platform.toLowerCase()}.webhook`, data };
  }
}

export const metaFacebookAdapter = new MetaAdapter("FACEBOOK");
export const metaInstagramAdapter = new MetaAdapter("INSTAGRAM");
