# P0 Security + P1 SEO/Performance — Final Report (2026-12-16)

Implemented after verification of an external code-review (see chat, 2026-12-15).
Backups of every replaced file: `landing-backup-2026-12-15/pre-p0p1/` (`.orig` copies).
Nothing was committed or pushed.

## P0 — Security fixes

| # | Issue | Fix | Files |
|---|---|---|---|
| 1 | Signin password-bypass: admin magic-link fallback ran on "invalid login" | Removed entirely. Password-only auth; generic 401; 403 unconfirmed; 503 disabled. Local mock login is dev-only, prod fails closed (503) | `api/auth/signin/route.ts` |
| 2 | Signup account-takeover: existing email → password reset + metadata overwrite | Existing email → **409**. No `updateUserById`, no password reset | `api/auth/signup/route.ts` |
| 3 | `listUsers()` full-table scans (signin + signup) | Removed everywhere; duplicate detected from `createUser` error code/message | signin, signup |
| 4 | Silent provisioning failure → ghost users with sessions | `provisionTenantForUser` checks every insert error, cleans up created org/workspace on failure and **throws**; signup additionally deletes the just-created auth user; no cookie issued on failure | `lib/auth/tenant-resolution.ts` (new), signup, signin |
| 5 | Fake/hardcoded tenant IDs in sessions (`org-<uid8>`, `org-apex-holding`/`ws-prod-01`) | All auth entry points resolve org/workspace/role from the **`memberships` table** via `resolveOrProvisionTenant` (provision-on-first-login for legacy users, fail-closed) | signin, signup, callback, me |
| 6 | Google callback: shared demo tenant for everyone + mock profile default | State-cookie CSRF check; verified Google profile bridged to a real Supabase user (create-on-first-OAuth); real tenant; mock path dev-only; `oauth.ts` mock unreachable in production | `api/auth/callback/route.ts`, `lib/auth/oauth.ts` |
| 7 | `/api/auth/login` mock OWNER session triggered by client-sent `isMockDev` **in production** | Mock path is development-only; production always starts real OAuth | `api/auth/login/route.ts` |
| 8 | MFA setup fell back to demo user when anonymous | Requires a real session (401 otherwise); only session identity used | `api/auth/mfa/setup/route.ts` |
| 9 | RBAC in-memory fixture fast-path granted roles before DB check | Fixtures honored only when `NODE_ENV !== "production"`; production always DB-backed | `lib/auth/rbac.ts` |
| 10 | `request-context` trusted `?workspaceId=` and fabricated org `org-apex-holding` | Query fallback dev-only (middleware is the prod enforcement point); organizationId never fabricated | `lib/context/request-context.ts`, `middleware.ts`, `lib/audit/audit-logger.ts` |
| 11 | Inconsistent logout (`/logout` never revoked Supabase session) | `/logout` now identical to `/signout`: Supabase signOut + audit + clear cookie. Both kept for compatibility | `api/auth/logout/route.ts` |
| 12 | `/me` ignored Supabase-authenticated users | Falls back to validated Supabase session (`auth.getUser`) with read-only memberships tenant resolution | `api/auth/me/route.ts` |
| 13 | Credential reveal masked a simulated string, never the real secret | Resolves the real secret (stored `encryptedValue` decrypted via KMS keyring, else provider env secret round-tripped through KMS encrypt→decrypt→mask), workspace-scoped 404, audit-logged, raw plaintext never returned; simulated value dev-only and labeled `source` | `api/credentials/reveal/route.ts` |
| 14 | `credentials/rotate` + generic webhooks defaulted to `usr-admin-01`/`ws-prod-01` | No demo defaults: rotate requires middleware identity (RBAC throws otherwise); webhooks require an identified workspace in production (400 otherwise) | rotate route, `api/webhooks/[provider]/route.ts` |

Also fixed along the way: signup starter-brand insert wrote `primary_color` (a `brand_kits` column) into `brands` — now brands + brand_kits are inserted correctly.

## P1 — SEO & performance

- **Metadata** (`src/app/layout.tsx`): `metadataBase`, title template, description, keywords, canonical `/`, OpenGraph + Twitter cards, robots directives, favicon. Landing-specific title/description/canonical/OG on `/` (`src/app/page.tsx`).
- **Viewport**: proper Next `viewport` export; removed manual `<meta viewport maximum-scale=1>` (accessibility).
- **Sitemap** (`src/app/sitemap.ts`): public landing only.
- **Robots** (`src/app/robots.ts` + synced `public/robots.txt`): allow `/`, disallow `/api/`, `/admin/` and all 10 authenticated app screens; sitemap + host from `NEXT_PUBLIC_APP_URL`.
  - ⚠ Deleting `public/robots.txt` was blocked by an automated safety check (irreversible-action guard). Both files now carry the same rules; delete `public/robots.txt` manually whenever convenient so only the generated one serves.
- **JSON-LD** structured data (SoftwareApplication + publisher contact `tech@techbridge.website`).
- **Fonts**: `next/font/google` (Plus Jakarta Sans + JetBrains Mono, `display: swap`, preloaded variables) replacing the render-blocking CSS `@import`; `globals.css` now uses `var(--font-sans/--font-mono)`.
- **SSR landing**: `src/app/page.tsx` is now a server component; client switching moved to `src/components/home/HomeGate.tsx` whose first render is the landing itself (no spinner gate — crawlers/LCP get real HTML; authenticated swap happens post-hydration).
- **Lazy loading**: `next/dynamic` for AuthPortal, BrandKitManager and the robot ChatBot.
- **`next.config.mjs`**: `poweredByHeader: false`, `compress: true`, AVIF/WebP images, `optimizePackageImports` for lucide-react/framer-motion. Existing security headers untouched.
- Site URL centralised in `src/lib/site-url.ts` (`NEXT_PUBLIC_APP_URL`, localhost fallback) — **set this env var in production** so canonicals/sitemap are absolute and correct.

## Tests run (sandbox)

- `npx tsc --noEmit` — **PASS (exit 0)** for the whole project.
- Compiled unit tests (node, mock Supabase admin): KMS encrypt→decrypt round-trip **PASS**; mask hides middle **PASS**; memberships-resolution returns DB tenant/role **PASS**; provisioning inserts org→workspace→membership→brand→brand_kit's full chain **PASS**; membership-insert failure **throws TenantProvisioningError and cleans up org+workspace (fail-closed) PASS**.
- ESLint on new P0/P1 files — **no errors reported**.
- KB/chatbot intent spot-checks still pass (earlier suites).

## Could not run in this sandbox (pre-existing environment limits — run on your machine)

- `npm test` (tsx/esbuild) and `npm run build` fail here because `node_modules` contains **Windows (win32-x64) binaries**; this Linux sandbox needs linux binaries. On your Windows machine these are the real gates:
  1. `npm run typecheck`
  2. `npm run lint`
  3. `npm test`
  4. `npm run build`
  5. `node tests/verify-invariants.js` (needs `npm run dev` running first — it failed here only with ECONNREFUSED :3000)
- Smoke checks worth doing in dev: signup new user (org/workspace/membership rows created, real UUIDs in cookie); duplicate signup → 409; wrong-password signin → 401 (no session); correct signin works; Google OAuth login lands in own workspace; credential reveal returns masked real secret with RBAC+audit; landing view-source contains H1/content HTML and `/sitemap.xml` + `/robots.txt` resolve.

## Notes / follow-ups (not in P0/P1 scope)

- Supabase project config: enable email confirmation properly now that signin's auto-confirm fallback is gone (or use admin-created invites).
- Some dev-only conveniences remain by design and are clearly guarded by `NODE_ENV !== "production"` (mock login, RBAC fixtures, tenant-resolver auto-provision, dev session secret fallbacks in `session.ts`/`edge-session.ts`, `.env.example` placeholder secrets — production startup already refuses known dev secrets via `src/lib/env.ts`).
- `middleware.ts` still accepts the custom HMAC session cookie as the primary auth for `/api/*` (by design — it's the app session); Supabase SDK-only sessions should use `/api/auth/session`/`/me` flows above.

## Owner local test results (2026-12-16, Windows machine)

- `node tests/verify-invariants.js` — **ALL PASS** (6/6): health, ready, publish idempotency (duplicate key returns same job), cross-tenant rotate → 403 expected, observability 200. The `POST /api/credentials/rotate 403` in the dev log is invariants test [5] working as designed, not a regression.
- `npm run typecheck` — **PASS**.
- `npm test` — **6/6 suites PASS** (adapters/circuit-breaker, policy gate, attribution, tenant isolation, idempotency, composer E2E).
- `npm run lint` — initially 3 ERRORS in `src/lib/auth/tenant-resolution.ts`: `eslint-disable` comments referenced `@typescript-eslint/no-explicit-any`, a rule not present in this project's ESLint config. Fixed 2026-12-16 by replacing the directives with plain comments; `tsc --noEmit` re-verified PASS. Remaining lint output is pre-existing **warnings only** (hooks/exhaustive-deps in content-studio files, `<img>` in SocialEngagementFeed) — not introduced by P0/P1.
- `npm run dev` — starts and serves correctly (Next 14.2.35).

## ChunkLoadError / hydration error (2026-12-16, owner browser console)

Symptoms: `SyntaxError: Invalid or unexpected token`, `ChunkLoadError: Loading chunk app/layout failed (timeout: /_next/static/chunks/app/layout.js)`, hydration replacement warning, `favicon.ico 404`.

Diagnosis: source files verified clean (no BOM/NUL/smart-quote corruption; `tsc --noEmit` PASS). Cause is a stale/corrupt `.next` dev chunk: the dev server kept running while layout/page/font/HomeGate structure changed underneath it; on Windows the old `app/layout.js` chunk stays locked/stale and the browser receives a non-JS/truncated response, which fails parsing and then hydration. Not a source syntax error.

Fixes applied in code:
- `src/app/icon.svg` added (same artwork as `public/favicon.svg`) so Next serves a proper icon and the `favicon.ico` 404 goes away.
- `OrbitScene.tsx`: reduced-motion preference now read in `useEffect` instead of the `useState` initializer (initializer read `window` on the client but `false` on the server — a hydration-mismatch risk for reduced-motion users).

Required local recovery (dev server must be stopped first so Windows unlocks `.next`):
1. Ctrl+C to stop `npm run dev`.
2. Delete the `.next` folder: PowerShell `Remove-Item -Recurse -Force .next` (in project root).
3. `npm run dev` again, then hard-refresh the browser (Ctrl+Shift+R). If still failing, clear site data for localhost in DevTools → Application → Clear storage.
