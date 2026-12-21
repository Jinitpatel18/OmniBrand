import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/**
 * Sitemap generation must not fail the build when the database is not
 * reachable. Only the public landing page is indexable (app screens are
 * noindex via middleware), so the sitemap lists that single entry.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date("2026-12-16"),
      changeFrequency: "weekly" as const,
      priority: 1,
    },
  ];
}
