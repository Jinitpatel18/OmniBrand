import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/**
 * P1 SEO: sitemap with ONLY the public landing page. All other
 * routes are authenticated app screens (also disallowed in
 * robots.ts) — listing them would invite crawlers into the app.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date("2026-12-16"),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
