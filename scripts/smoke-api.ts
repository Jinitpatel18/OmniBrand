/**
 * Fast API, SSR SEO & Security Smoke Suite for OmniBrand OS.
 *
 * Runs against live production or local/staging with zero external dependencies
 * and zero mutations (never creates records or publishes to social networks).
 *
 * Usage:
 *   npm run smoke:api
 *   SMOKE_BASE_URL=http://127.0.0.1:3000 npm run smoke:api
 */

const BASE_URL = (process.env.SMOKE_BASE_URL || "https://omnibrand-ten.vercel.app").replace(/\/$/, "");
const IS_LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(BASE_URL);
const EXPECT_AUTH = process.env.SMOKE_EXPECT_AUTH
  ? process.env.SMOKE_EXPECT_AUTH === "true"
  : !IS_LOCAL;

interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function record(name: string, ok: boolean, detail: string) {
  results.push({ name, ok, detail });
  const icon = ok ? "PASS" : "FAIL";
  console.log(`[${icon}] ${name} — ${detail}`);
}

async function fetchWithTimeout(path: string, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${BASE_URL}${path}`, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "OmniBrand-Smoke-QA/1.0" },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  console.log(`\n=== OmniBrand OS Smoke Suite ===`);
  console.log(`Target: ${BASE_URL} (strictAuth=${EXPECT_AUTH})\n`);

  // 1. Health probes
  try {
    const res = await fetchWithTimeout("/api/health");
    record("API /api/health", res.ok, `HTTP ${res.status}`);
  } catch (err: any) {
    record("API /api/health", false, err?.message || "request failed");
  }

  try {
    const res = await fetchWithTimeout("/api/health/ready");
    record("API /api/health/ready", res.status === 200, `HTTP ${res.status}`);
  } catch (err: any) {
    record("API /api/health/ready", false, err?.message || "request failed");
  }

  // 2. SSR & SEO Sanity on "/"
  try {
    const res = await fetchWithTimeout("/");
    const html = await res.text();
    const hasH1 = /<h1[\s>]/i.test(html);
    const metaMatch =
      /<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(html) ||
      /<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i.exec(html);
    const metaLen = (metaMatch?.[1] || "").trim().length;
    const metaOk = metaLen >= 120 && metaLen <= 160;
    const hasJsonLd = /application\/ld\+json/i.test(html);

    record("Page / returns 200", res.status === 200, `HTTP ${res.status}`);
    record("SSR <h1> present on /", hasH1, hasH1 ? "found <h1> in server HTML" : "missing <h1> (spinner?)");
    record(
      "Meta description length (120-160)",
      metaOk,
      metaLen > 0 ? `${metaLen} chars` : "missing meta description"
    );
    record("JSON-LD schema on /", hasJsonLd, hasJsonLd ? "found application/ld+json" : "missing JSON-LD");
  } catch (err: any) {
    record("Page / SSR & SEO", false, err?.message || "request failed");
  }

  // 3. Crawlability assets
  for (const asset of ["/robots.txt", "/sitemap.xml", "/llms.txt"]) {
    try {
      const res = await fetchWithTimeout(asset);
      const body = await res.text();
      record(`SEO ${asset}`, res.status === 200 && body.trim().length > 20, `HTTP ${res.status}, ${body.length} bytes`);
    } catch (err: any) {
      record(`SEO ${asset}`, false, err?.message || "request failed");
    }
  }

  // 4. Security: Protected API routes must reject unauthenticated calls in production
  if (EXPECT_AUTH) {
    for (const protectedRoute of [
      "/api/brands",
      "/api/campaigns",
      "/api/contacts",
      "/api/seo/gsc",
      "/api/seo/ga4",
    ]) {
      try {
        const res = await fetchWithTimeout(protectedRoute);
        record(
          `Auth gate ${protectedRoute}`,
          res.status === 401,
          res.status === 401 ? "HTTP 401 (protected)" : `Expected 401, got HTTP ${res.status}`
        );
      } catch (err: any) {
        record(`Auth gate ${protectedRoute}`, false, err?.message || "request failed");
      }
    }
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed.\n`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("[SMOKE_API_FATAL]", err);
  process.exit(1);
});
