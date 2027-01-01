import { test, expect } from "@playwright/test";

/**
 * OmniBrand OS — Automated E2E Smoke Suite.
 *
 * Designed to run safely against live production (read-only) OR staging/local:
 * - Zero spam / zero real social publishing mutations.
 * - Catches SSR/SEO regressions, JS runtime crashes, broken auth portals,
 *   and API health regressions immediately after deploy or via daily cron.
 */

test.describe("Public Landing, SEO & Crawlability", () => {
  test("Landing page renders hero <h1>, valid meta description & no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));

    const res = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);

    // Primary <h1> must be visible
    await expect(page.locator("h1").first()).toBeVisible({ timeout: 15_000 });

    // Meta description must stay in optimal 120-160 char window
    const metaDesc = await page.locator('meta[name="description"]').getAttribute("content");
    expect(metaDesc).toBeTruthy();
    expect((metaDesc || "").trim().length).toBeGreaterThanOrEqual(120);
    expect((metaDesc || "").trim().length).toBeLessThanOrEqual(160);

    // Core CTA & modules visible
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("#modules")).toBeAttached();
    await expect(page.locator("#pricing")).toBeAttached();

    expect(errors, `Uncaught page errors:\n${errors.join("\n")}`).toEqual([]);
  });

  test("Crawlability endpoints return 200", async ({ request }) => {
    for (const path of ["/robots.txt", "/sitemap.xml", "/llms.txt"]) {
      const res = await request.get(path);
      expect(res.status(), `${path} status`).toBe(200);
      const text = await res.text();
      expect(text.trim().length, `${path} body`).toBeGreaterThan(20);
    }
  });
});

test.describe("Auth Portal & Legal Routes", () => {
  for (const route of ["/signin", "/sign-up", "/privacy-policy", "/terms", "/data-deletion"]) {
    test(`${route} loads cleanly with HTTP 200`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));

      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status()).toBe(200);
      await expect(page.locator("body")).not.toBeEmpty();
      expect(errors).toEqual([]);
    });
  }

  test("AuthPortal renders Sign Up / Sign In options", async ({ page }) => {
    await page.goto("/signin", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /Sign In/i }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: /Google/i }).first()).toBeVisible();
  });
});

test.describe("Optional Authenticated Workspace Smoke (Staging / QA Account)", () => {
  const email = process.env.SMOKE_TEST_EMAIL;
  const password = process.env.SMOKE_TEST_PASSWORD;

  test.skip(!email || !password, "Set SMOKE_TEST_EMAIL & SMOKE_TEST_PASSWORD to run authenticated smoke flow.");

  test("Sign in -> Brand Workspace -> Campaign Manager -> Analytics/ROI -> SEO/GEO", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/signin", { waitUntil: "domcontentloaded" });
    await page.locator('input[type="email"]').fill(email!);
    await page.locator('input[type="password"]').fill(password!);
    await page.locator('button[type="submit"]').click();

    // AuthPortal switches AppShell into the authenticated workspace in-place (URL stays /signin until navigated)
    await expect(page.locator('aside nav a[href="/brand-workspace"]')).toBeVisible({ timeout: 25_000 });

    for (const route of ["/brand-workspace", "/social-hub", "/campaign-manager", "/analytics-roi", "/seo-geo"]) {
      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `${route} status`).toBe(200);
      await expect(page.locator("body")).not.toBeEmpty();
    }

    expect(errors).toEqual([]);
  });
});
