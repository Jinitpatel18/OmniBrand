# OmniBrand OS

Enterprise Autonomous Marketing & Customer Engagement OS — multi-tenant
(Organization → Workspace → Brand) social publishing, omnichannel messaging,
AI content studio, CRM, analytics, and automation in one Next.js app.

**Stack:** Next.js 14 (App Router) · TypeScript (strict) · Tailwind · Zustand ·
Supabase (Postgres + Auth) · Prisma · Docker (app + worker + Postgres + Redis + MinIO)

## Quick start (local dev)

Prereqs: Node 20, npm. (Docker path below needs Docker Desktop instead.)

```powershell
copy .env.example .env        # fill in Supabase + DATABASE_URL + secrets
npm install
npx prisma generate
npx prisma migrate deploy     # baseline + social_accounts/publish_jobs
npm run dev                   # http://localhost:3000
```

Without Postgres handy, the Docker stack provides app + scheduler worker +
Postgres + Redis + MinIO:

```powershell
copy .env.example .env        # set real secrets via env interpolation defaults are dev-only
docker compose up --build     # app :3000, worker polls publish_jobs
```

> The app **fails fast at startup** if required env vars are missing
> (`src/lib/env.ts`). In production it also refuses known dev-default secrets.

## Commands

| Command | What |
|---|---|
| `npm run dev` / `npm run build` / `npm run start` | Next.js dev/build/start |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint (next/core-web-vitals) |
| `npm test` | 6 custom suites (adapters, policy gate, attribution, tenant isolation, idempotency, composer e2e) — dev-only; `/api/tests/run` returns 404 in production |
| `npm run worker` | Scheduling worker: polls `publish_jobs`, publishes due Meta/Ayrshare jobs |
| `npm run worker -- --once` | One worker batch then exit (cron-style check) |
| `npx prisma migrate deploy` | Apply DB migrations |
| `npx prisma studio` | Browse data |

## Facebook / Instagram (Direct Meta Graph API)

Publishing to Facebook Pages + Instagram Professional accounts is wired
end-to-end: OAuth connect (Social Hub → *Connect Meta accounts*), encrypted
token storage, "post now", and **scheduled posts** via `POST /api/publish`
with `scheduledAt` executed by the Docker worker.

👉 **Start here: [docs/meta-setup-guide.md](docs/meta-setup-guide.md)** —
click-by-click Meta app creation, permissions, App Review checklist, and
troubleshooting. In short: create the app at developers.facebook.com, put
`META_APP_ID`/`META_APP_SECRET` in `.env`, add
`http://localhost:3000/api/meta/callback` as a Valid OAuth Redirect URI,
then connect from Social Media Hub.

## Project map

- `src/app/` — 12 pages + 25+ API routes (auth, tenancy, campaigns, contacts,
  media, AI, publish, meta/*, health, webhooks)
- `src/lib/meta/` — Graph API client, OAuth state, publisher (encrypted tokens)
- `src/lib/adapters/` — Ayrshare + Meta + SMS/email adapters behind one interface
- `src/lib/queue/publishing-queue.ts` — in-memory executor; durable truth is
  the `publish_jobs` table + `scripts/worker.ts`
- `src/store/index.ts` — Zustand store (demo seeding is dev-only)
- `prisma/` — datamodel + migrations (`migrations-init/` seeds Docker Postgres)
- `supabase/schema.sql` — equivalent Supabase-hosted schema
- `docs/` — handover report, migration strategy, RLS policies, Meta guide

## Notes

- Line endings are LF via `.gitattributes` (`* text=auto eol=lf`).
- Tenant isolation is enforced by middleware (`x-workspace-id` + session)
  and workspace-scoped Prisma queries (`workspace_id`).
- See `docs/OmniBrand_OS_Project_Assignment_Report.md` for product/business context.
