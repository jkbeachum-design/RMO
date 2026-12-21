# RMO Compliance — Project Status

**Product:** RMO Compliance  
**Owner:** Jonathan Beachum (`jbeachum@buildmyoffice.com`)  
**Repo:** [jkbeachum-design/RMO](https://github.com/jkbeachum-design/RMO)  
**Status date:** 2026-12-21  
**Audience:** Internal product / ops snapshot (Jonathan & Eric own-use first; not a B2B launch checklist)

---

## 1. What this is

RMO Compliance helps California **Responsible Managing Officers** organize and automate day-to-day information from company operators, so oversight evidence stays CSLB-aligned (supervision, control, multi-firm limits, bonds/BQI hygiene, audit defense).

**Primary loop (live on `main`):**

1. Operator check-in (structured mobile PWA form; voice dial-in on hold in UI)  
2. Claude extracts structured compliance data (voice path) / structured form maps fields (PWA)  
3. Rule engine raises risk flags  
4. Row lands in Supabase `compliance_logs` (projects/subs upserted; private storage paths)  
5. RMO reviews in the dashboard; digests / ntfy / email fire when configured  
6. Monthly audit sign-off + multi-page PDF/ZIP defense export  

**Positioning:** Built first for Jonathan’s own RMO practice (Beachum + Vanguard with Eric). B2B/SaaS extras stay out of scope for “call finished.”

---

## 2. Live deployment

| Surface | URL / location | Status |
|---------|----------------|--------|
| **Frontend (production)** | https://rmo.buildmyoffice.com | **Live** — matched `main` (CLI deploy ~Nov 30, 2026) |
| **Backend (Express)** | `temporary-speedy-ochre-5dx4e3g.vercel.app` | **Stale** as of Dec 21 audit — still Sep 11 (`88c7b3c`); needs redeploy from `main` (see [DEPLOY.md](../DEPLOY.md)) |
| **Custom domain DNS** | Cloudflare → Vercel CNAME for `rmo` | **Done** |
| **Database** | Supabase Postgres + Storage | **Live**; migrations **`001`–`015`** applied |
| **Operator dial-in** | +1 (916) 848-5224 | Number exists; **call-in UI on hold** (`CALL_IN_ENABLED=false`) |

Vercel projects:

- Frontend: `rmo-compliance-frontend` (Root Directory = `frontend/`)
- Backend: Express project (`vercel.json` → `src/server.js`)

### Stale-backend note (Dec 21, 2026)

On the live Sep 11 backend: `POST /api/submit-report` returned **500** without a secret (instead of **401**), and `/api/webhooks/retell` accepted unauthenticated requests. That revision also wrote **public** file URLs into a bucket that became **private** on Oct 11. Current `main` requires `RETELL_WEBHOOK_SECRET` (fallback `RETELL_API_KEY`) on submit, PATCH compliance-logs, and the Retell webhook, and stores **storage paths** only. The frontend Vercel env historically lacked that secret — set it on the **frontend** project as well so the Next.js operator proxy can authenticate to Express (secret never goes to the browser). Full steps: [DEPLOY.md](../DEPLOY.md).

---

## 3. Pilot companies & people

| License | Company | Jonathan’s role | Other principal |
|---------|---------|-----------------|-----------------|
| **#836089** | Beachum Construction | Sole proprietor / RMO | — |
| **#1160775** | Vanguard Property Maintenance | RMO | Eric — ADMIN / principal |

Auth email for Jonathan: **`jbeachum@buildmyoffice.com`**.

**Eric email:** All RMO notification mail for Eric routes to **`eric@vanguardsvc.com`**. Login address `ericj379@gmail.com` is hard-blocklisted and redirected in code (`src/alertRecipients.js` + `frontend/src/lib/alertRecipients.ts`) — it must **never** receive product email.

---

## 4. Stack

| Layer | Choice |
|-------|--------|
| Backend | Node.js, Express 5 (`src/server.js`), Vercel Node |
| Frontend | Next.js 14 App Router, React 18, TypeScript, Tailwind |
| AI / voice | Retell webhook (`call_ended`) → Anthropic Claude extraction |
| Rules | Express + per-license `compliance_settings`; low-involvement uses UTC calendar days |
| Database | Supabase (Postgres) + RLS policies (defense in depth) |
| Storage | Private Supabase bucket `compliance-documents` + `/api/files` signed access |
| Auth | **Supabase Auth** (email/password) + HMAC-signed `rmo_session` cookies + `user_licenses` |
| Alerts | Resend (email) + ntfy push + optional Twilio; allowlist/blocklist/redirects |
| PDF / export | Client + server audit PDF; ZIP evidence package |
| PWA | Operator install + service worker + IndexedDB offline queue |

---

## 5. Feature inventory & status

Status key: **DONE** / **PARTIAL** / **PLANNED**.

### 5.1 Auth, tenancy & roles

| Feature | Status | Notes |
|---------|--------|-------|
| Supabase Auth email/password | **DONE** | Cutover migration `008`; forgot/reset shipped |
| HMAC-signed sessions (`SESSION_SECRET`) | **DONE** | Cookie still drives dashboard / operator after Auth verify |
| Per-license membership (`user_licenses`) | **DONE** | |
| RLS policies on core tables | **DONE** | |
| Retell / proxy shared secret | **DONE** on `main` | Must be set on **both** Vercel projects before backend redeploy |
| Roles matrix + invites | **DONE** | |
| Company onboarding wizard | **DONE** | |
| `PILOT_PASSWORD` | **Removed** | Deprecated; do not set |

### 5.2 Operator intake

| Feature | Status | Notes |
|---------|--------|-------|
| Structured PWA submit + history edits | **DONE** | Cookie session → Next proxy → Express |
| Offline PWA (SW + IndexedDB queue) | **DONE** | See [OFFLINE_PWA.md](./OFFLINE_PWA.md) |
| Voice check-in pipeline | **DONE** in backend | UI dial CTA on hold |
| Private storage paths for uploads | **DONE** on `main` | Migration `010`; live backend redeploy required |

### 5.3 Rules, inbox, alerts, push

| Feature | Status | Notes |
|---------|--------|-------|
| Rule engine + configurable settings | **DONE** | |
| Inbox + critical alerts | **DONE** | |
| Morning digests + reminders | **DONE** | Frontend Vercel cron |
| ntfy push for RMOs | **DONE** | Settings UI + `rmo_push_log` (`015`) |
| Eric → `eric@vanguardsvc.com` | **DONE** | Never Gmail |

### 5.4 Supervision, portfolio, vault, audit

Unchanged spine from earlier status: supervision activities, firm portfolio / 3-firm / 90-day clocks, projects/subs/vault, monthly audit + PDF/ZIP export — all **DONE** at MVP depth. Calendar, messaging, billing, hash-chained timeline remain **PLANNED** (out of own-use “call finished”).

---

## 6. Database migrations (applied through 015)

| # | File | Purpose |
|---|------|---------|
| 001 | `001_auth_company_isolation.sql` | Users, `user_licenses`, RLS |
| 002 | `002_compliance_documents_bucket.sql` | Storage bucket |
| 003 | `003_supervision_activities.sql` | Supervision log |
| 004 | `004_firm_portfolio_clocks.sql` | Associations + 90-day clocks |
| 005 | `005_compliance_settings_digests.sql` | Rules + digests |
| 006 | `006_roles_onboarding.sql` | Invites / onboarding fields |
| 007 | `007_license_number_unique.sql` | License number uniqueness |
| 008 | `008_supabase_auth_cutover.sql` | Supabase Auth linkage |
| 009 | `009_projects_subs_vault.sql` | Projects / subs / vault |
| 010 | `010_private_compliance_documents_bucket.sql` | Private bucket |
| 011 | `011_rmo_alert_settings.sql` | Per-RMO ntfy/email settings |
| 012 | `012_users_phone.sql` | User phone |
| 013 | `013_activity_events.sql` | Operator activity |
| 014 | `014_report_reminders.sql` | Biweekly CEO reminders |
| 015 | `015_rmo_push_log.sql` | ntfy push log |

---

## 7. What’s next for own-use (not B2B)

1. **Redeploy Express backend** from current `main` and set frontend `RETELL_WEBHOOK_SECRET` — see [DEPLOY.md](../DEPLOY.md).  
2. Run the post-deploy checklist (401 without secret; operator submit/edit; Eric mail route).  
3. Keep B2B signup, billing, and multi-tenant marketing work **parked**.

---

## 8. Related docs

| Doc | Topic |
|-----|-------|
| [DEPLOY.md](../DEPLOY.md) | Env var names, deploy steps, post-deploy checks |
| [AUTH.md](./AUTH.md) | Supabase Auth + sessions |
| [ALERTS.md](./ALERTS.md) | Inbox, digests, ntfy, allowlist/blocklist |
| [OFFLINE_PWA.md](./OFFLINE_PWA.md) | Operator offline dogfood |
| [RETELL.md](./RETELL.md) | Webhook notes |
| [RULES.md](./RULES.md) | Configurable rules |
| [PORTFOLIO.md](./PORTFOLIO.md) | Firm clocks |
| [ROLES.md](./ROLES.md) | Roles + onboarding |
| [EXPORT.md](./EXPORT.md) | Audit defense package |

---

## 9. One-line summary

**Own-use product on `main`:** Supabase Auth, offline operator PWA, ntfy push, migrations through 015, Eric mail → `eric@vanguardsvc.com` — blocked from going live end-to-end until the **stale Express backend** is redeployed with matching webhook/proxy secrets.
