import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/**
 * Step 1 SEO: web app manifest (installability, theme color, icons).
 * Served at /manifest.webmanifest and linked automatically by Next.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OmniBrand OS — Marketing & Customer Engagement Platform",
    short_name: "OmniBrand",
    description:
      "Create once. Publish everywhere. Engage intelligently. Measure everything. Multi-tenant marketing OS for agencies and brands.",
    start_url: "/",
    scope: SITE_URL,
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#4F46E5",
    icons: [
      {
        src: "/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
