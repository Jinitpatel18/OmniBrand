# OmniBrand × Meta (Facebook + Instagram) — Setup Guide

**Status:** Code is fully wired. This guide covers the parts only **you** can do:
creating the Meta developer/app accounts, pasting 2 secrets into `.env`, and
passing Meta App Review. ~45–60 minutes of setup + Meta's review time.

**How it works in OmniBrand (already built):**

```
Social Hub → "Connect Meta accounts"
  → GET /api/meta/connect        (OAuth dialog, signed state)
  → Facebook login + pick Page
  → GET /api/meta/callback       (code → long-lived token → Page token)
  → tokens stored AES-256-GCM encrypted in social_accounts
Publishing:
  • "Post now"  → POST /api/meta/publish
  • Scheduled   → POST /api/publish { scheduledAt } → publish_jobs QUEUED
                  → Docker worker (scripts/worker.ts) publishes when due
                  → Facebook: POST /{page}/feed|photos
                  → Instagram: POST /{ig}/media → poll → /media_publish
```

Permissions requested: `pages_show_list`, `pages_read_engagement`,
`pages_manage_posts`, `instagram_basic`, `instagram_content_publish`.

---

## Part 1 — Prerequisite accounts (10 min)

Instagram publishing via the Graph API has hard requirements — check these first:

1. **Facebook account** (your personal login becomes the app admin).
2. A **Facebook Page** for the business/brand.
3. An **Instagram Professional account** (Business or Creator — convert in the
   Instagram app: Settings → Account type → Switch to Business/Creator),
   **linked to that Facebook Page** (Instagram app → Settings → Business →
   Page, or Meta Business Suite → Settings → Instagram).
   Personal/Private IG accounts cannot publish via API. Error `1349070`
   ("account type") almost always means this step was skipped.

## Part 2 — Create the Meta app (15 min)

1. Go to **developers.facebook.com** → Log in → **My Apps → Create App**.
2. App name: `OmniBrand`. Contact email: your business email. **Create app.**
3. In the app dashboard, **Add products**:
   - **Facebook Login** (needed for OAuth + Page permissions)
   - **Instagram** (Graph API)
   - **Webhooks** (optional now; used for token-expiry alerts)
4. Left sidebar → **Facebook Login → Settings**:
   - **Valid OAuth Redirect URIs**:
     `http://localhost:3000/api/meta/callback` (local dev)
     Add your real domain later, e.g. `https://app.yourdomain.com/api/meta/callback`
   - Save.
5. **Settings → Basic**: copy **App ID** and **App Secret**
   (App Secret: click *Show* → re-enter password).

> **App Mode matters:** While the app is in **Development mode**, only people
> with a role on the app (Admin/Developer/Tester) can connect accounts and
> publish — perfect for testing with your own Page/IG. Real customers can
> only connect after **App Review** grants Advanced Access (Part 5).

## Part 3 — Connect OmniBrand to the app (5 min)

In `omnibrand/.env` (never commit this file):

```ini
META_APP_ID=<your App ID>
META_APP_SECRET=<your App Secret>
META_GRAPH_VERSION=v21.0
META_REDIRECT_URI=http://localhost:3000/api/meta/callback
META_WEBHOOK_VERIFY_TOKEN=<any random string you invent, e.g. a uuid>
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Then apply the new tables and restart everything:

```powershell
npm install                 # once — installs the pinned tsx devDependency
npx prisma generate
npx prisma migrate deploy   # creates social_accounts + publish_jobs (+ baseline)
npm run dev                 # or: docker compose up -d app worker
```

## Part 4 — Test the connection (10 min)

1. Open **http://localhost:3000**, sign in, go to **Social Media Hub**.
2. In the **Meta — Facebook Pages & Instagram** panel, click
   **Connect Meta accounts**.
3. Log in to Facebook, choose the **Page(s)** to manage, allow the permissions.
   You return to Social Hub with a green "Connected: …" notice.
4. In the panel, type a caption → **Post now to Facebook** → check the Page.
5. **Scheduling test** (API):

```powershell
$body = @{
  idempotencyKey = "sched-test-001"
  channels       = @("FACEBOOK")
  caption        = "Scheduled with OmniBrand"
  scheduledAt    = (Get-Date).AddMinutes(2).ToUniversalTime().ToString("o")
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/publish `
  -Headers @{ "x-workspace-id" = "<your-workspace-id>" } -Body $body -ContentType "application/json"
# → 202 { status: "SCHEDULED" }. Watch the worker: docker compose logs -f worker
```

Instagram notes: posts need a **publicly reachable HTTPS image URL**
(localhost/MinIO-private URLs will be rejected by Meta). The composer/media
studio URLs work once media is served from a public/CDN URL.

## Part 5 — Go live for all users (App Review)

Until this is done, only app-role users (you + testers) can connect.
Checklist before submitting (**App Review → Permissions and features**):

- [ ] **Privacy Policy URL** hosted on your domain (required; write a 1-page
  policy covering: data collected, Meta data use, retention, contact email).
  OmniBrand does not ship this page yet — add `/privacy` before submitting.
- [ ] **Data Deletion Callback URL** (or instructions URL) — required.
  Suggested future endpoint: `DELETE /api/meta/accounts` + a GDPR delete page.
- [ ] **App icon** (1024×1024) in Settings → Basic; **Category** set
  (e.g. Business); **App Domains** = your domain.
- [ ] **Business verification** (Meta Business Settings → Business Info) —
  Meta may require it for `instagram_content_publish` Advanced Access.
- [ ] For **each permission**, request Advanced Access with:
  - Use case: "OmniBrand lets businesses schedule and publish posts to
    their own Facebook Page / linked Instagram Professional account."
  - **Screencast/video**: record the full flow — Social Hub → Connect →
    Facebook consent screen → Connected accounts list → Post now → post
    visible on the Page/IG. Reviewers reject what they can't reproduce.
- [ ] Add **Test Users** (Roles → Test Users) so reviewers can test without
  your accounts; give them a test Page + IG Business account.
- [ ] Submit; typical review: a few days. Answer reviewer questions in the
  App Review thread; rejected → fix, add clearer video, resubmit.

After approval: switch app to **Live mode**, update `.env` with the real
domain redirect URI, add it in Facebook Login settings, redeploy.

## Webhooks (optional, 5 min)

App dashboard → **Webhooks** → Facebook + Instagram →
Callback URL `https://YOUR-DOMAIN/api/meta/webhook`, Verify token =
`META_WEBHOOK_VERIFY_TOKEN` from `.env`, subscribe to `feed` / `media`
fields. OmniBrand verifies `X-Hub-Signature-256` and handles
`reauth_required` (marks accounts EXPIRED → UI prompts reconnect).

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `meta_not_configured` on connect | `META_APP_ID/SECRET` missing in `.env` (restart app after editing). |
| Redirect URI mismatch error | `META_REDIRECT_URI` must match character-for-character with Facebook Login → Settings (scheme, port, trailing details). |
| `no_facebook_pages_found` | The FB user manages no Page, or didn't select any Page in the consent dialog — reconnect. |
| Error 190 (token) | Token expired/revoked. Disconnect in Social Hub and reconnect. IG user tokens last ~60 days and auto-refresh in OmniBrand when <7 days remain. |
| Error 1349070 / "not a Business account" | IG account is Personal/Private or not linked to the Page (Part 1). |
| Error 100 / media param | Image URL not public, wrong format, or Facebook photo URL unreachable. Use a public HTTPS image. |
| Error #10 "permission not granted" | Expected in Development mode for non-role users — that's Part 5 (App Review). The account owner/admin always works. |
| Scheduled post never fires | Worker not running: `docker compose logs -f worker`; check `publish_jobs` row status/error_message in Postgres. `npm run worker -- --once` for a one-shot check. |
| Reviewer rejected: "can't reproduce" | Your screencast must show the *permission being used*, from connect to visible published post. Re-record with captions. |

## Security notes (already handled in code)

- Access tokens are stored **AES-256-GCM encrypted** (`social_accounts.access_token_encrypted`); API responses never return tokens.
- OAuth `state` is HMAC-signed + 10-minute expiry (CSRF protection).
- Tenant isolation: accounts are workspace-scoped; cross-tenant access returns 403.
- Disconnect revokes at Meta (best-effort) and wipes the stored token.
