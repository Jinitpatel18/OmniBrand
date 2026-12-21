import type { Metadata } from "next";
import { HomeGate } from "@/components/home/HomeGate";

/**
 * Home route — SERVER component (P1 SEO/perf). The landing page is
 * now rendered to HTML on the server (crawlable, fast LCP) instead
 * of behind a client-side spinner. Auth-state switching happens in
 * the client HomeGate after hydration.
 */
export const metadata: Metadata = {
  // `absolute` prevents the layout title template from duplicating
  // "| OmniBrand OS" after this already-brand-prefixed title.
  title: { absolute: "OmniBrand OS — Run Every Brand. Publish Everywhere." },
  description:
    "OmniBrand OS unifies social publishing, WhatsApp/RCS/SMS, brand-aware AI content, CRM and revenue attribution in one friendly workspace for agencies and multi-brand teams. Get started in seconds — no technical skills needed.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "OmniBrand OS — Run Every Brand. Publish Everywhere.",
    description:
      "One workspace for social, WhatsApp/email, AI content in your brand voice, CRM and attribution. Create once, publish everywhere, measure everything.",
    url: "/",
    type: "website",
    siteName: "OmniBrand OS",
  },
  twitter: {
    card: "summary_large_image",
    title: "OmniBrand OS — Run Every Brand. Publish Everywhere.",
    description:
      "One workspace for social, WhatsApp/email, AI content in your brand voice, CRM and attribution. No technical skills needed.",
  },
};

export default function HomePage() {
  return <HomeGate />;
}
