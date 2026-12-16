# Landing page — analytics, chatbot & rollback

Rebuilt 2026-12-15. Files changed:

| File | Change |
|---|---|
| `src/components/landing/LandingPage.tsx` | Replaced (was 97 lines). Customer-facing page: hero + 3D orbit, 10 modules, 5-step composer, analytics, comparison, pricing, FAQ. Props (`onGetStarted`, `onViewDemo`) unchanged, so `src/app/page.tsx` needed no changes. |
| `src/components/landing/OrbitScene.tsx` | New. CSS-3D Organisation→Workspace→Brand prism + orbiting channel chips + canvas constellation. No new dependency (`three` is not in `package.json`). Mouse-move parallax tilt; freezes under `prefers-reduced-motion`. |
| `src/components/landing/AnalyticsDashboard.tsx` | New. Tabs: Codebase / Product surface / Funnel targets. |
| `src/components/chat/ChatBot.tsx` | Replaced. Multi-turn OmniBot with quick questions, typing state, local KB first, `/api/ai/chat` fallback. |
| `src/lib/landing/project-data.ts` | New. Single source of truth: computed analytics, module list, stack, KB intents, `trackEvent()`. Pure data — imported by client components **and** the chat API route so they can't drift. |
| `src/app/api/ai/chat/route.ts` | Replaced placeholder echo with the same KB server-side (same `{ response }` contract, plus `intent`). Upgrade path to RAG/LLM is documented in the file. |
| `src/app/layout.tsx` | Optional GA4/Plausible `<Script>` loaders, gated on env vars. |
| `.env.example` | Added `NEXT_PUBLIC_GA4_ID=` / `NEXT_PUBLIC_PLAUSIBLE_DOMAIN=` (blank = disabled). |

**Rollback:** originals are in `landing-backup-2026-12-15/` (`LandingPage.tsx.orig`, `ChatBot.tsx.orig`, `chat-route.ts.orig`). Copy them back over the `src/` files to revert. Nothing was pushed or deployed.

## What the numbers are (and are not)

Dashboard figures were computed from this repo on 2026-12-15, excluding `node_modules/` and `.next/`:

- 223 files · 45,818 lines (code + docs + SQL)
- `src/` areas: features 18,612 lines / 59 files · lib 11,326 / 55 · app 8,129 / 48 · components 3,358 / 15 · store 1,246 / 1
- 12 pages · 33 API routes · 11 Prisma models · 104 `.ts` + 87 `.tsx` files
- "~92% core complete" is the handover report's "~90–95%" (2026-12-10), not a fresh audit.

Funnel bars are **targets** from `docs/OmniBrand_OS_Project_Assignment_Report.md` §5 (visitor→signup 3–5%, trial→paid 10–15%, LTV:CAC ≥ 3:1). They are labelled as targets in the UI. Real rates require traffic data — see below.

## Enabling real visitor analytics

1. Create a GA4 property (or a Plausible site) for your landing domain.
2. Set in `.env` (see `.env.example` §10):
   - `NEXT_PUBLIC_GA4_ID=G-XXXXXXXXXX`, and/or
   - `NEXT_PUBLIC_PLAUSIBLE_DOMAIN=app.yourdomain.com`
3. Redeploy/restart. `src/app/layout.tsx` loads the scripts only when set; every event also pushes to `window.dataLayer`, so everything is inspectable in GA4 DebugView / Tag Manager without code changes.

Event catalog (`trackEvent()` in `project-data.ts` — never throws, no-op pre-hydration):

| Event | Fires when | Props |
|---|---|---|
| `landing_view` | Landing mounts | `page=landing` |
| `hero_cta_click` | Hero Get started / Demo | `cta=get_started\|demo` |
| `module_card_click` | Module card CTA | `module=<name>` |
| `analytics_tab_view` | Dashboard visible / tab switch | `tab=codebase\|product\|funnel` |
| `faq_open` | FAQ opened | `index=<n>` |
| `pricing_cta_click` | Pricing CTA | `plan=enterprise_pro` |
| `chat_open` | OmniBot opened | — |
| `chat_question` | Question asked (local KB or API) | `length=<chars>` — content is **not** sent |

## Chatbot knowledge

Intents in `project-data.ts`: overview, modules (all 10), vs Buffer/Hootsuite/HubSpot/Jasper, USPs, stack, Meta publishing/composer, security/multi-tenancy/RBAC, analytics & codebase size, pricing (with the honest Phase-5 billing caveat), setup (local/Docker/Meta), roadmap (Phases 4–8), status/tests, channels, demo, contact. To teach it something new, add an intent there — UI and API pick it up automatically.

## Verification done at build time

- Backups taken before overwriting; no push/deploy (per repo-owner rule).
- `npm run typecheck` / `npm run lint` / build: run after this change — see the delivery summary for results. (`/api/tests/run` stays dev-only; the 6-suite pack is unchanged.)
- Manual check: open `/` signed-out → 3D scene animates, chips orbit, tilt follows mouse; open OmniBot and ask "What does it cost?" / "Is it secure?" / "How do I run it locally?"; scroll to Project analytics and switch tabs.

## v3 upgrade (2026-12-15)

- Previous version backed up to `landing-backup-2026-12-15/v2/*.orig` (renamed `.orig` so TypeScript ignores them — do **not** keep `.tsx` backups inside the project).
- **Contact email:** `CONTACT_EMAIL` in `src/lib/landing/project-data.ts` is the single source for footer/contact/pricing/chatbot mailto links. It currently holds the placeholder `hello@omnibrand.io` — replace with the real inbox and every link updates.
- **API & Pages section:** `PAGE_INVENTORY` (12 pages) and `API_INVENTORY` (33 routes / 46 handlers, grouped) in `project-data.ts`; HTTP methods parsed from each `route.ts` and cross-checked programmatically (0 missing, 0 mismatches). Landing has a searchable/filterable API tab + pages table.
- **Pricing:** 3 tiers in `PRICING_TIERS` — Starter $29, Growth $99 (replaces old single Enterprise Pro), Enterprise $249, with monthly/annual (×10) toggle. Starter/Enterprise are **proposed** prices needing owner confirmation before billing (Phase 5).
- **3D cube v3:** glowing faces with moving sheen, counter-rotating inner core cube, corner nodes, halo + floor grid, bobbing/pulsing shadow, rAF-lerped parallax with idle sway.

## v4 light theme (2026-12-15, owner feedback on screenshot)

Owner found v3 (full-dark) low-contrast and poorly structured, and asked for the old cube back. Changes:
- **Old 3D cube restored:** `OrbitScene.tsx` replaced with the v2 backup (simple prism + orbiting chips + constellation). The v3 "new cube" is saved as `landing-backup-2026-12-15/OrbitScene-v3-new-cube.tsx.orig`; v3 dark page as `LandingPage-v3-dark.tsx.orig`.
- **Light structure:** page `#F6F8FB`, white header/cards/tables, slate-900 headings, slate-600 body. Dark appears only in three intentional places: the hero cube showcase panel (`#060913`, so the old cube keeps contrast), the analytics dashboard panel, and the footer (`#0B1120`). Contact card is a blue gradient.
- All v3 content retained: features bento, module grid, 5-step composer, API & Pages inventory (searchable), analytics, comparison, 3-tier pricing with toggle, FAQ, contact, footer with `CONTACT_EMAIL` mailto.
- Verified: `tsc --noEmit` exit 0; grep confirms 0 `core-face` markers (new cube gone) and dark backgrounds only at hero panel + footer in `LandingPage.tsx`.

## v5 friendly UI (2026-12-15)
- **Analytics removed from landing** per owner request: no AnalyticsDashboard import/section/nav link/stats strip in `LandingPage.tsx` (component file kept on disk, unused). Landing flow is now: Hero → Channels → Features → Modules → How it works → Pricing → FAQ → Developers (API & Pages) → Contact → Footer.
- ChatBot restyled light (white panel, slate-100 bubbles, gradient FAB) to match. KB analytics answer updated (no landing-dashboard claim).
- Backups: `landing-backup-2026-12-15/v4-light/`.

## v6 vibrant + robot (2026-12-15)
- Email set to owner-provided `tech@techbridge.website` (single `CONTACT_EMAIL` constant).
- **Developers/API section removed from landing** (nav/section/footer) per owner request. Inventory data remains in `project-data.ts` for OmniBot answers only. Analytics remains removed.
- Vibrant gradient design: gradient hero mesh + blobs, tinted feature cards, colour-rotating module icons, gradient How-it-works band, gradient highlighted Growth pricing tier, gradient footer strip.
- **OmniBot robot:** custom SVG mascot (`RobotMascot` in ChatBot.tsx) with blinking eyes + waving arm. Intro teaser: big robot bounces in ~1.2s with "Hello!" bubble, waves once (visible ~7s), then tucks to the round gradient button; hovering the button brings a mini waving robot + "Hi there! Tap to chat"; click opens a larger 420px gradient-header chat panel. Reduced-motion skips the intro.
- Backups: `landing-backup-2026-12-15/v5-friendly/`.

## v6.1 light footer (2026-12-15)
Owner: dark footer was hard to see. Footer changed from `#0B1120` dark to white bg (`bg-white`, slate-900 headings, slate-600/15px links, slate-50 copyright bar); gradient top strip and gradient email pill kept for colour. Only remaining `text-white` in footer is on the gradient logo tile + email button (intentional, high contrast). Backed up v6 in `landing-backup-2026-12-15/v6-vibrant/`. `tsc --noEmit` exit 0.
