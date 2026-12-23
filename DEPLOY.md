# Deploy — Jonathan & Eric (own-use)

Do **not** treat this as a B2B/SaaS rollout. Goal: frontend (`rmo.buildmyoffice.com`) and Express backend stay on the same `main` revision, with webhook/proxy auth and private storage paths working for Beachum + Vanguard.

## Auth model (already on `main`)

| Surface | Who authenticates | How |
|---------|-------------------|-----|
| Browser → Next.js `/api/operator/submit-report` and `/api/operator/logs/:id` | Signed-in **operator** (`rmo_session` cookie + Supabase Auth login) | Membership check, then server-side proxy |
| Next.js → Express `POST /api/submit-report` / `PATCH /api/compliance-logs/:id` | Shared secret **only on the server** | `Authorization: Bearer …` + `x-retell-signature` |
| Retell → Express `POST /api/webhooks/retell` | Same shared secret | Bearer or `x-retell-signature` / `x-webhook-secret` |

The secret is **never** shipped to browser JS. If the frontend Vercel project lacks `RETELL_WEBHOOK_SECRET` (or fallback `RETELL_API_KEY`), operator submit/edit returns **503** before calling Express. Express itself returns **401** when the secret is missing or wrong in production.

Uploads store **storage object paths** (private bucket), not public Supabase URLs. The UI opens files via `/api/files` signed redirects.

## Env vars (names only)

Set these in the Vercel project settings (Production). Values are not documented here.

### Backend Express project (`vercel.json` → `src/server.js`)

| Name | Notes |
|------|--------|
| `SUPABASE_URL` | Required |
| `SUPABASE_KEY` | service_role — required |
| `ANTHROPIC_API_KEY` | Required for Retell extraction |
| `RETELL_WEBHOOK_SECRET` | Required in production (preferred) |
| `RETELL_API_KEY` | Optional fallback if webhook secret unset |
| `SUPABASE_STORAGE_BUCKET` | Optional; default `compliance-documents` |
| `ANTHROPIC_MODEL` | Optional |
| `DASHBOARD_URL` | Frontend origin for alert links |
| `RESEND_API_KEY` | Optional email |
| `ALERT_FROM_EMAIL` | Optional |
| `RMO_ALERT_EMAIL` | Optional default |
| `RMO_ALERT_PHONE` | Optional |
| `ALERT_EMAIL_ALLOWLIST` | Optional pilot gate |
| `ALERT_EMAIL_BLOCKLIST` | Optional extras (`ericj379@gmail.com` is always blocked in code and redirected) |
| `ALERT_EMAIL_REDIRECTS` | Optional `from=to` pairs |
| `ALERT_PHONE_ALLOWLIST` | Optional |
| `ALERT_PHONE_BLOCKLIST` | Optional |
| `TWILIO_ACCOUNT_SID` | Optional SMS |
| `TWILIO_AUTH_TOKEN` | Optional |
| `TWILIO_FROM_NUMBER` | Optional |

### Frontend Next.js project (Root Directory = `frontend/`)

| Name | Notes |
|------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | Required |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Required |
| `NEXT_PUBLIC_SITE_URL` | `https://rmo.buildmyoffice.com` |
| `SUPABASE_KEY` | service_role — server only |
| `SESSION_SECRET` | Required in production (≥16 chars) |
| `BACKEND_URL` | Express base URL (prefer over public) |
| `NEXT_PUBLIC_BACKEND_URL` | Optional alias if `BACKEND_URL` unset |
| `RETELL_WEBHOOK_SECRET` | **Required for operator submit/edit proxy** (same value as backend) |
| `RETELL_API_KEY` | Optional fallback for that proxy |
| `RESEND_API_KEY` | Optional digests / reminders / RMO email |
| `ALERT_FROM_EMAIL` | Optional |
| `RMO_ALERT_EMAIL` | Optional |
| `ALERT_EMAIL_ALLOWLIST` | Optional |
| `ALERT_EMAIL_BLOCKLIST` | Optional |
| `ALERT_EMAIL_REDIRECTS` | Optional |
| `CRON_SECRET` | Required for Vercel Cron digests |
| `DIGEST_SECRET` | Optional legacy alias for cron |
| `ANTHROPIC_API_KEY` | Optional AI help / fill-form |
| `ANTHROPIC_FILL_MODEL` | Optional |
| `NTFY_URL` | Optional default ntfy server |
| `NTFY_TOPIC` | Optional |
| `NTFY_TOKEN` | Optional |
| `DASHBOARD_URL` / `NEXT_PUBLIC_APP_URL` | Optional alert link bases |
| `TWILIO_ACCOUNT_SID` | Phone OTP (same as Beachum portal) |
| `TWILIO_AUTH_TOKEN` | Phone OTP |
| `TWILIO_FROM_NUMBER` | Optional; defaults to shop toll-free `+18669581776` |
| `RMO_OTP_DEV_REVEAL` | Preview only — never set in production |

Do **not** set `PILOT_PASSWORD` (deprecated / ignored).

Do **not** put `RETELL_WEBHOOK_SECRET`, `SUPABASE_KEY`, or `SESSION_SECRET` in any `NEXT_PUBLIC_*` variable.

## Deploy steps

1. Confirm env vars above exist on **both** Vercel projects (especially frontend `RETELL_WEBHOOK_SECRET` + `BACKEND_URL`, and backend `RETELL_WEBHOOK_SECRET`).
2. Deploy **backend** from repo root to the Express Vercel project (CLI or Git integration) so it matches current `main` (not the Sep 11 revision).
3. Point Retell’s webhook URL at `{BACKEND}/api/webhooks/retell` with the same shared secret Retell is configured to send (or that Express expects via Bearer / signature headers).
4. Deploy **frontend** from `frontend/` (or the frontend Vercel project with Root Directory `frontend/`) so `rmo.buildmyoffice.com` stays on the same commit as the backend.
5. Do **not** change Supabase schema or bucket privacy as part of a routine code deploy (migrations `001`–`015` are already the live baseline).
6. Smoke-test using the checklist below before telling Jonathan/Eric it is ready.

Local reference:

```bash
# Backend
npm install
cp .env.example .env   # fill locally; never commit
npm run dev

# Frontend
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

## Post-deploy checklist

1. **No secret → 401 on Express**
   - `POST {BACKEND}/api/submit-report` with no auth headers → **401**
   - `PATCH {BACKEND}/api/compliance-logs/{any-id}` with no auth → **401**
   - `POST {BACKEND}/api/webhooks/retell` with no auth → **401**
2. **Signed-in operator can submit**
   - Log in as a CEO/operator → `/operator/submit-report` → submit a test report → **200** and a new row in history / RMO inbox.
3. **Signed-in operator can edit**
   - `/operator/history` → edit that report → save → **200** and updated fields.
4. **Eric email routing**
   - Any notification path that would target Eric’s login Gmail must deliver to **`eric@vanguardsvc.com`** and **never** `ericj379@gmail.com` (code redirect + hard blocklist). Confirm with a digest/reminder/alert dry-run or a single Resend test if mail is enabled.
5. **Private storage**
   - New upload on a report stores a path like `{license}/{timestamp}-file`, not a `/object/public/…` URL; opening the file works via `/api/files`.

## Stale-backend warning

As of the Dec 2026 audit: frontend production matched `main`, but the Express project at `temporary-speedy-ochre-5dx4e3g.vercel.app` was still on **Sep 11** code (`88c7b3c`) — unauthenticated webhook accepted, submit returned **500** without a secret, and uploads assumed public URLs. Redeploying backend from current `main` is required; frontend alone is not enough.
