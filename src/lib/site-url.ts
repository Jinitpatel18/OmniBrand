/**
 * Canonical site origin for SEO metadata/sitemap/robots.
 * Set NEXT_PUBLIC_APP_URL in production (e.g. https://app.yourdomain.com).
 * Lives in lib — not exported from layout.tsx (Next restricts route-file exports).
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
