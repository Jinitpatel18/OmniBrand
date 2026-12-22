import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

// Dynamically generate sitemap based on all indexable app routes
// This ensures all app pages are discoverable by search engines

// Public, indexable routes that should appear in the sitemap
// These are routes that are crawlable (not blocked by robots.txt) and have public content
const INDEXABLE_ROUTES = [
  "/",
  "/seo-geo",
  "/features",
  "/modules",
  "/how",
  "/pricing",
  "/faq",
  "/contact",
];

// Additional routes that may have per-route metadata
// These are loaded from route-level metadata if available
const getRouteMetadata = (pathname: string): { title?: string; description?: string; priority?: number } => {
  try {
    // Try to import route-specific metadata
    // This is a dynamic check - in production, you'd want a more robust system
    const routeMap: Record<string, { title?: string; description?: string; priority?: number }> = {
      "/": {
        title: "OmniBrand OS — Run Every Brand. Publish Everywhere.",
        description: "OmniBrand OS unifies social publishing, WhatsApp/RCS/SMS, brand-aware AI content, CRM and revenue attribution in one friendly workspace for agencies and multi-brand teams. Get started in seconds — no technical skills needed.",
        priority: 1.0,
      },
      "/seo-geo": {
        title: "OmniBrand SEO & GEO Dashboard",
        description: "Manage SEO metadata, hreflang tags, and geo-targeting for all your brands in one place.",
        priority: 0.9,
      },
      "/features": {
        title: "Features | OmniBrand OS",
        description: "Four capabilities share the same brand kit, contacts and data: Safe sending, Brand-aware AI, Multi-brand isolation, Publishing that never loses a post.",
        priority: 0.8,
      },
      "/modules": {
        title: "Product Map | OmniBrand OS",
        description: "Ten connected areas — click any card to open it in the live demo. Product modules for social publishing, AI content, CRM, analytics and more.",
        priority: 0.7,
      },
      "/how": {
        title: "How It Works | OmniBrand OS",
        description: "From idea to scheduled post in five friendly steps. Brand first, AI second, your approval before anything goes out.",
        priority: 0.7,
      },
      "/pricing": {
        title: "Pricing | OmniBrand OS",
        description: "Simple pricing, room to grow. Starter ($29/mo) is one brand on social. Growth ($99/mo) adds omnichannel hub, CRM, full attribution, 5 workspaces and priority support.",
        priority: 0.8,
      },
      "/faq": {
        title: "FAQ | OmniBrand OS",
        description: "Questions, answered plainly. What is OmniBrand OS? Which channels can I publish to? Do I need technical skills? Pricing and trial information.",
        priority: 0.6,
      },
      "/contact": {
        title: "Contact Us | OmniBrand OS",
        description: "Let's make your brand iconic. Email us at tech@techbridge.website or create a workspace via the live demo.",
        priority: 0.5,
      },
    };

    return routeMap[pathname] || { priority: 0.5 };
  } catch {
    return { priority: 0.5 };
  }
};

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = SITE_URL.replace(/\/$/, "");

  // Build sitemap entries from indexable routes
  const sitemapEntries = INDEXABLE_ROUTES.map((route) => {
    const metadata = getRouteMetadata(route);
    const url = new URL(`${baseUrl}${route}`);

    return {
      url: url.toString(),
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: metadata.priority ?? 0.5,
    };
  });

  // Also include any routes that have route-level metadata exports
  // (e.g., src/app/seo-geo/layout.tsx has custom metadata)
  // We check for these by trying to discover them
  try {
    // Check if seo-geo has custom sitemap handling
    const meta = require("./seo-geo/layout.tsx").metadata;
    // If seo-geo has its own metadata, it's already in INDEXABLE_ROUTES
  } catch {
    // No custom metadata, continue with default
  }

  return sitemapEntries;
}