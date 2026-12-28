import {
  IntegrationAdapter,
  AdapterCapability,
  PublishPayload,
  PublishResult,
  AnalyticsParams,
  AnalyticsResult,
  WebhookResult,
} from "./base-adapter";
import { publishViaYoutube } from "@/lib/youtube/publisher";
import { getCircuitBreaker } from "@/lib/resilience/circuit-breaker";

export class YoutubeAdapter implements IntegrationAdapter {
  id = "adapter-youtube";
  name = "YouTube Data API v3 (Videos & Shorts)";
  provider = "YOUTUBE";
  capabilities: AdapterCapability[] = ["PUBLISH", "READ", "ANALYTICS"];

  private circuitBreaker = getCircuitBreaker("YOUTUBE_UPLOAD", {
    failureThreshold: 5,
    cooldownPeriodMs: 30_000,
    timeoutMs: 60_000,
  });

  async connect(credentials: Record<string, string>) {
    if (!credentials.workspaceId) {
      return { success: false, error: "YouTube connect requires OAuth at /api/youtube/connect" };
    }
    return { success: true, accountId: "youtube_channel" };
  }

  async disconnect(_accountId: string) {
    return true;
  }

  async publish(payload: PublishPayload): Promise<PublishResult> {
    const workspaceId = payload.metadata?.workspaceId as string | undefined;
    if (!workspaceId) {
      return {
        success: false,
        errorCode: "ERR_AUTH_EXPIRED",
        errorMessage: "Missing workspaceId in publish metadata; cannot locate connected YouTube channel.",
      };
    }

    return this.circuitBreaker.execute(async () => {
      const result = await publishViaYoutube({
        workspaceId,
        caption: payload.content,
        mediaUrls: payload.mediaUrls,
        isShort: true,
      });
      if (!result.success) {
        return { success: false, errorCode: result.errorCode, errorMessage: result.errorMessage };
      }
      return {
        success: true,
        postId: result.postId,
        externalUrl: result.externalUrl,
        publishedAt: new Date().toISOString(),
        rawResponse: { provider: "YOUTUBE_DATA_API_V3" },
      };
    });
  }

  async fetchAnalytics(_params: AnalyticsParams): Promise<AnalyticsResult> {
    return { impressions: 0, clicks: 0, spend: 0, conversions: 0, revenue: 0 };
  }

  async handleWebhook(rawBody: string): Promise<WebhookResult> {
    return { handled: true, event: "youtube.webhook", data: JSON.parse(rawBody || "{}") };
  }
}

export const youtubeAdapter = new YoutubeAdapter();
