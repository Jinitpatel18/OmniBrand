import { IntegrationAdapter } from "./base-adapter";
import { ayrshareAdapter } from "./ayrshare";
import { linkedinAdapter, xAdapter, pinterestAdapter } from "./direct-social";
import { metaInstagramAdapter, metaFacebookAdapter } from "./meta";
import { smsCloudHubAdapter } from "./smscloud-hub";
import { emailAdapter } from "./email";
import { gscAdapter, ga4Adapter, gbpAdapter } from "./google-search-console";
import { metaAdsAdapter, googleAdsAdapter } from "./meta-ads";
import { aiGatewayAdapter } from "./ai-gateway";
import { youtubeAdapter } from "./youtube";

export const ADAPTER_REGISTRY: Record<string, IntegrationAdapter> = {
  AYRSHARE: ayrshareAdapter,
  INSTAGRAM: metaInstagramAdapter,
  LINKEDIN: linkedinAdapter,
  X: xAdapter,
  FACEBOOK: metaFacebookAdapter,
  PINTEREST: pinterestAdapter,
  TIKTOK: ayrshareAdapter,
  YOUTUBE: youtubeAdapter,
  SMSCLOUD_HUB: smsCloudHubAdapter,
  WHATSAPP: smsCloudHubAdapter,
  SMS: smsCloudHubAdapter,
  RCS: smsCloudHubAdapter,
  EMAIL: emailAdapter,
  GOOGLE_SEARCH_CONSOLE: gscAdapter,
  GA4: ga4Adapter,
  GOOGLE_BUSINESS: gbpAdapter,
  META_ADS: metaAdsAdapter,
  GOOGLE_ADS: googleAdsAdapter,
  AI_GATEWAY: aiGatewayAdapter,
};

export function getAdapter(provider: string): IntegrationAdapter | undefined {
  return ADAPTER_REGISTRY[provider.toUpperCase()];
}

export function getAllAdapters(): IntegrationAdapter[] {
  return Object.values(ADAPTER_REGISTRY);
}
