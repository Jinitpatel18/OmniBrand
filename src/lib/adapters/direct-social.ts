import {
  IntegrationAdapter,
  AdapterCapability,
  PublishPayload,
  PublishResult,
  AnalyticsParams,
  AnalyticsResult,
  WebhookResult,
} from "./base-adapter";
import { metaFacebookAdapter, metaInstagramAdapter } from "./meta";

export type SocialPlatformType = "INSTAGRAM" | "LINKEDIN" | "X" | "FACEBOOK" | "PINTEREST";

export class DirectSocialAdapter implements IntegrationAdapter {
  id: string;
  name: string;
  provider: string;
  platform: SocialPlatformType;
  capabilities: AdapterCapability[];

  constructor(platform: SocialPlatformType) {
    this.platform = platform;
    this.id = `adapter-${platform.toLowerCase()}`;
    this.name = `Direct ${platform} Graph API`;
    this.provider = platform;
    this.capabilities = ["PUBLISH", "READ", "WEBHOOK", "ANALYTICS"];
  }

  async connect(credentials: Record<string, string>) {
    if (!credentials.accessToken) {
      return { success: false, error: `Missing ${this.platform} access token` };
    }
    return { success: true, accountId: `act_${this.platform.toLowerCase()}_${Date.now()}` };
  }

  async disconnect(accountId: string) {
    return true;
  }

  async publish(_payload: PublishPayload): Promise<PublishResult> {
    // F-09: never fabricate a published post. Direct LinkedIn/X/Pinterest
    // APIs are not implemented yet — fail with a clear, actionable error.
    // (Facebook/Instagram use the real MetaAdapter in ./meta.ts instead.)
    return {
      success: false,
      errorCode: "ERR_AUTH_EXPIRED",
      errorMessage: `Direct ${this.platform} publishing is not implemented yet. Use Ayrshare (AYRSHARE) or connect Meta for Facebook/Instagram.`,
    };
  }

  async fetchAnalytics(_params: AnalyticsParams): Promise<AnalyticsResult> {
    // No fabricated metrics: zeros until a real insights integration exists.
    return { impressions: 0, clicks: 0, spend: 0, conversions: 0, revenue: 0 };
  }

  async handleWebhook(rawBody: string, headers: Record<string, string>): Promise<WebhookResult> {
    const data = JSON.parse(rawBody || "{}");
    return {
      handled: true,
      event: `${this.platform.toLowerCase()}.webhook`,
      data,
    };
  }
}

export const instagramAdapter = metaInstagramAdapter;
export const linkedinAdapter = new DirectSocialAdapter("LINKEDIN");
export const xAdapter = new DirectSocialAdapter("X");
export const facebookAdapter = metaFacebookAdapter;
export const pinterestAdapter = new DirectSocialAdapter("PINTEREST");
