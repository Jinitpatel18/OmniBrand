import { ImageResponse } from "next/og";

/**
 * Step 1 SEO (2026-12-16): generated Open Graph / Twitter share image
 * (1200×630). Previously openGraph had no `images`, so link shares
 * (WhatsApp, LinkedIn, X, Slack…) rendered blank previews.
 */
export const runtime = "edge";

export const alt = "OmniBrand OS — Run Every Brand. Publish Everywhere.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "72px 80px",
          background: "linear-gradient(120deg, #1D4ED8 0%, #6D28D9 55%, #E11D48 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 76,
              height: 76,
              borderRadius: 20,
              background: "rgba(255,255,255,0.18)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 34,
              fontWeight: 800,
            }}
          >
            OB
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>OMNIBRAND OS</div>
        </div>
        <div style={{ marginTop: 44, fontSize: 64, fontWeight: 800, lineHeight: 1.08, maxWidth: 980 }}>
          Run Every Brand. Publish Everywhere.
        </div>
        <div style={{ marginTop: 26, fontSize: 30, lineHeight: 1.4, color: "#E0E7FF", maxWidth: 940 }}>
          Social, WhatsApp &amp; email, AI content in your brand voice, CRM and revenue attribution — in one friendly workspace.
        </div>
        <div style={{ marginTop: 40, fontSize: 24, fontWeight: 600, color: "#FDE68A" }}>
          tech@techbridge.website
        </div>
      </div>
    ),
    { ...size },
  );
}
