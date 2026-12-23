# Imperia Roofing — own-use onboarding

**Company:** Imperia Roofing and Exteriors (dba Imperia Roofing)  
**CSLB:** `#1145489`  
**Owner:** Max Otto Suter  
**RMO:** Jonathan Beachum  

## What already existed

RMO Compliance is multi-company via `licenses` + `user_licenses`. Beachum (`#836089`) and Vanguard (`#1160775`) were already isolated; Jonathan can hold RMO on multiple licenses and switch in the dashboard. Operator submit + one-tap **Mark reviewed** (with optional notes / timestamp) already exist and are reused — no parallel Job Start / Friday roll-up forms.

## What migration `016` adds

- Imperia license row + Jonathan’s RMO (and OPERATOR) membership  
- Firm portfolio association for Imperia  
- Default `compliance_settings` with **reminders off** until Jonathan picks a cadence  
- `users.phone_e164`, `login_otp_codes`, `auth_request_log`, `user_sessions` for phone/email OTP + sign-out-everywhere  
- `report_cadence` may be `per_job` | `weekly` | `biweekly` | `monthly` (missed-report reminders follow whatever is configured — no hard-coded “two Fridays”)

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
2. **Report cadence** for Imperia (per job / weekly / biweekly / monthly) and whether reminders are on  
3. Apply migration `016` on Supabase before production use  
4. Set frontend env: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `RESEND_API_KEY` (email OTP fallback)

## Reuse existing report flow

Operators use `/operator/submit-report` as today. Jonathan reviews on `/dashboard/[logId]` with **Mark reviewed**. Cadence/reminders are per-license under Settings → Rules.
