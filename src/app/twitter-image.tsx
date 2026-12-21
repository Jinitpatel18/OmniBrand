/**
 * Step 1 SEO: Twitter/X card image reuses the generated OG image
 * (same 1200×630 branded artwork) so `summary_large_image` cards
 * never fall back to a blank preview.
 */
export { default, alt, size, contentType } from "./opengraph-image";

export const runtime = "edge";
