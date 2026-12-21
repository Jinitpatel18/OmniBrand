import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "OmniBrand SEO & GEO Dashboard",
  description: "Manage SEO metadata, hreflang tags, and geo-targeting for all your brands in one place.",
  openGraph: {
    title: "OmniBrand SEO & GEO Dashboard",
    description: "Manage SEO metadata, hreflang tags, and geo-targeting for all your brands.",
    url: "/seo-geo",
    type: "website",
    siteName: "OmniBrand OS",
  },
  twitter: {
    card: "summary_large_image",
    title: "OmniBrand SEO & GEO Dashboard",
    description: "Manage SEO metadata, hreflang tags, and geo-targeting for all your brands.",
  },
};

export default function SeoGeoLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
