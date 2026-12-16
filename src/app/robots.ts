import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/**
 * P1 SEO: generated robots.txt. Public landing (/) is crawlable;
 * API, admin and all authenticated app screens are disallowed
 * (replaces the previous public/robots.txt which only blocked /api/).
 */
const PRIVATE_PATHS = [
  "/api/",
  "/admin/",
  "/brand-workspace",
  "/social-hub",
  "/content-studio",
  "/campaign-manager",
  "/omnichannel-hub",
  "/ai-agent-centre",
  "/customer-crm",
  "/analytics-roi",
  "/seo-geo",
  "/automation-centre",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
