import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedFavicon } from "@/components/layout/AnimatedFavicon";
import { CONTACT_EMAIL } from "@/lib/landing/project-data";
import { SITE_URL } from "@/lib/site-url";

const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID;
const PLAUSIBLE_DOMAIN = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;

const SITE_TITLE = "OmniBrand OS — AI-Powered Marketing & Customer Engagement Platform";
const SITE_DESCRIPTION =
  "Create once. Publish everywhere. Engage intelligently. Measure everything. OmniBrand OS unifies social publishing, WhatsApp/RCS/SMS, AI content studio, CRM, SEO and revenue attribution for agencies and multi-brand teams — no coding skills needed.";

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
    <html lang="en" className="light">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
        />
        {/* PWA icons for iOS and Android */}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
      </head>
      <body className="antialiased bg-slate-50 text-slate-900 dark:bg-[#060913] dark:text-slate-100 min-h-screen">
        {/* Structured data for search engines (P1 SEO) */}
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <AnimatedFavicon />
        {/* PWA Service Worker registration */}
        <Script
          id="sw-registration"
          strategy="afterInteractive"
        >
          {`
            if ('serviceWorker' in navigator) {
              window.addEventListener('load', function() {
                navigator.serviceWorker.register('/sw.js').then(function(reg) {
                  console.log('Service Worker registered', reg);
                }).catch(function(err) {
                  console.log('Service Worker registration failed', err);
                });
              });
            }
          `}
        </Script>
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
