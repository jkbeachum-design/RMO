# Imperia Roofing — own-use onboarding

**Company:** Imperia Roofing and Exteriors (dba Imperia Roofing)  
**CSLB:** `#1145489`  
**Owner:** Max Otto Suter  
**RMO:** Jonathan Beachum  

## What already existed

RMO Compliance is multi-company via `licenses` + `user_licenses`. Beachum (`#836089`) and Vanguard (`#1160775`) were already isolated; Jonathan can hold RMO on multiple licenses and switch in the dashboard. Operator submit + one-tap **Mark reviewed** (with optional instructions / timestamp) already exist and are reused.

## Reporting (legal research — final)

- **Default cadence:** every two weeks — same as Vanguard. Still configurable per company (`weekly` / `biweekly` / `monthly`) under Settings → Rules.
- **One biweekly report** (existing `/operator/submit-report`): lists every **active and newly signed** job with address, scope, contract price, start and finish dates, plus any **problems** (complaints, injuries, nonpayment, failed inspections).
- **Per-job touch:** one-line note **or** photo (site visit / photo review) so each job shows at least one touch.
- **RMO review:** timestamped **Mark reviewed** plus optional instructions on each report.
- **Not built:** separate Job Start notices, weekly roll-ups, or hard-coded “two missed Fridays” alerts. Missed-report reminders follow whatever cadence is configured for that company.

## What migrations add

**`016`**
- Imperia license row + Jonathan’s RMO (and OPERATOR) membership  
- Firm portfolio association for Imperia  
- Default `compliance_settings` with **reminders off**, `report_cadence='biweekly'`, anchor = current date (so turning reminders on does not immediately show ~60 days overdue)  
- `users.phone_e164`, `login_otp_codes`, `auth_request_log`, `user_sessions` for phone/email OTP + sign-out-everywhere  

**`017`**
- Drop `UNIQUE (user_id)` on `compliance_settings` so Jonathan can save Rules for Beachum, Vanguard, **and** Imperia  

**Does not** create Imperia operator logins or change Eric/Vanguard memberships.

## Login (matches Beachum Construction portal)

1. User enters mobile → 6-digit SMS from shop line (`TWILIO_*`, default From `+18669581776`)  
2. Session ~**180 days**, backed by `user_sessions`  
3. **Email code** fallback when SMS is unset or fails (`RESEND_API_KEY`)  
4. Password login remains  
5. Rate limits + lock after repeated wrong codes  
6. Team settings: **Sign out everywhere** per user  

Users need `phone_e164` set (Account settings phone field syncs it) before phone login works.

## Jonathan decisions still needed

1. **Who at Imperia gets logins?** (names + mobile + email) — invite from Team settings after migration  
2. Whether to turn **reminders on** for Imperia (cadence already defaults to biweekly)  
3. Apply migrations `016` and `017` on Supabase before production use  
4. Set frontend env: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `RESEND_API_KEY` (email OTP fallback)

## Reuse existing report flow

Operators use `/operator/submit-report`. Jonathan reviews on `/dashboard/[logId]` with **Mark reviewed**. Cadence/reminders are per-license under Settings → Rules.
