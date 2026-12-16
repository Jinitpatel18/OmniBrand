import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { CONTACT_EMAIL } from "@/lib/landing/project-data";
import { SITE_URL } from "@/lib/site-url";

const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID;
const PLAUSIBLE_DOMAIN = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;

const SITE_TITLE = "OmniBrand OS — AI-Powered Marketing & Customer Engagement Platform";
const SITE_DESCRIPTION =
  "Create once. Publish everywhere. Engage intelligently. Measure everything. OmniBrand OS unifies social publishing, WhatsApp/RCS/SMS, AI content studio, CRM, SEO and revenue attribution for agencies and multi-brand teams — no coding skills needed.";

/**
 * Fonts via next/font (P1): self-hosted by Next at build time with
 * preload + display:swap — replaces the render-blocking CSS @import
 * to Google Fonts (better LCP/CLS).
 */
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

/** P1 SEO: proper metadataBase/canonical/OG/Twitter/robots (was title+description only). */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s | OmniBrand OS",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "marketing platform", "social media management", "multi-brand marketing", "agency software",
    "WhatsApp marketing", "AI content studio", "CRM", "revenue attribution", "SEO tools",
    "omnichannel messaging",
  ],
  authors: [{ name: "OmniBrand OS", url: SITE_URL }],
  creator: "OmniBrand OS",
  publisher: "OmniBrand OS",
  applicationName: "OmniBrand OS",
  category: "business software",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "OmniBrand OS",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  icons: { icon: "/favicon.svg" },
};

/** P1: proper Viewport export (replaces manual <meta viewport maximum-scale=1>, which hurts a11y). */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#060913",
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "OmniBrand OS",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description: SITE_DESCRIPTION,
  url: SITE_URL,
  offers: { "@type": "Offer", price: "29", priceCurrency: "USD" },
  publisher: {
    "@type": "Organization",
    name: "OmniBrand OS",
    url: SITE_URL,
    email: CONTACT_EMAIL,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`light ${jakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="antialiased bg-slate-50 text-slate-900 dark:bg-[#060913] dark:text-slate-100 min-h-screen">
        {/* Structured data for search engines (P1 SEO) */}
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <AppShell>{children}</AppShell>
        {/* Landing analytics — no-ops until IDs are set in .env (docs/landing-analytics.md) */}
        {GA4_ID ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`} strategy="afterInteractive" />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA4_ID}');`}
            </Script>
          </>
        ) : null}
        {PLAUSIBLE_DOMAIN ? (
          <Script
            src="https://plausible.io/js/script.js"
            data-domain={PLAUSIBLE_DOMAIN}
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  );
}
