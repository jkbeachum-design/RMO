-- Imperia company + phone/email OTP login + revocable sessions + per-job cadence.
-- Idempotent. Does not modify Vanguard/Eric rows beyond leaving them alone.
-- Data API GRANTs required for new public tables (see 008 / 009 house rules).

-- ---------------------------------------------------------------------------
-- 1. Imperia Roofing and Exteriors (dba Imperia Roofing) — CSLB #1145489
--    Jonathan Beachum is RMO. No Imperia operator users are seeded here —
--    Jonathan invites them after deciding who gets access.
-- ---------------------------------------------------------------------------
INSERT INTO public.licenses (
  license_number,
  entity_name,
  entity_type,
  rmo_name,
  business_address,
  classification,
  license_issue_date,
  license_expire_date,
  workers_comp_status,
  onboarding_step,
  onboarding_completed_at
)
SELECT
  '1145489',
  'Imperia Roofing and Exteriors',
  'Corporation',
  'Jonathan Beachum',
  'TBD',
  'C-39',
  CURRENT_DATE,
  (CURRENT_DATE + INTERVAL '2 years')::date,
  'UNKNOWN',
  'company',
  NULL
WHERE NOT EXISTS (
  SELECT 1 FROM public.licenses WHERE license_number = '1145489'
);

-- Jonathan RMO membership (and operator view) for Imperia when his user exists
INSERT INTO public.user_licenses (user_id, license_id, role)
SELECT u.id, l.id, 'RMO'
FROM public.users u
CROSS JOIN public.licenses l
WHERE lower(u.user_email) = 'jbeachum@buildmyoffice.com'
  AND l.license_number = '1145489'
ON CONFLICT (user_id, license_id, role) DO NOTHING;

INSERT INTO public.user_licenses (user_id, license_id, role)
SELECT u.id, l.id, 'OPERATOR'
FROM public.users u
CROSS JOIN public.licenses l
WHERE lower(u.user_email) = 'jbeachum@buildmyoffice.com'
  AND l.license_number = '1145489'
ON CONFLICT (user_id, license_id, role) DO NOTHING;

-- Firm portfolio association for Imperia (same pattern as migration 004)
INSERT INTO public.qualifier_firm_associations (
  user_id, license_id, eligibility_basis, ownership_pct, associated_at, status
)
SELECT u.id, l.id, 'PRIMARY', NULL, now(), 'ACTIVE'
FROM public.users u
CROSS JOIN public.licenses l
WHERE lower(u.user_email) = 'jbeachum@buildmyoffice.com'
  AND l.license_number = '1145489'
  AND NOT EXISTS (
    SELECT 1 FROM public.qualifier_firm_associations q
    WHERE q.user_id = u.id AND q.license_id = l.id AND q.disassociated_at IS NULL
  );

-- Default compliance settings for Imperia (reminders OFF until Jonathan configures cadence)
INSERT INTO public.compliance_settings (
  license_id,
  reminder_enabled,
  report_cadence,
  report_due_weekday,
  report_anchor_date,
  created_at,
  updated_at
)
SELECT l.id, false, 'biweekly', 4, CURRENT_DATE, now(), now()
FROM public.licenses l
WHERE l.license_number = '1145489'
ON CONFLICT (license_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Phone E.164 for OTP (keep phone_number for display; normalize into phone_e164)
-- ---------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS phone_e164 text;

COMMENT ON COLUMN public.users.phone_e164 IS
  'Mobile in E.164 (+19165551212) for SMS one-time codes. NULL = no phone login.';

CREATE UNIQUE INDEX IF NOT EXISTS users_phone_e164_uidx
  ON public.users (phone_e164)
  WHERE phone_e164 IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. OTP codes (phone or email channel) — hashed, single-use, lock after fails
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.login_otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL CHECK (channel IN ('phone', 'email')),
  destination text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  attempt_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS login_otp_codes_dest_created_idx
  ON public.login_otp_codes (channel, destination, created_at DESC);

COMMENT ON TABLE public.login_otp_codes IS
  'Hashed 6-digit login codes (SMS or email). Single-use; ~10 min TTL; lock after failed attempts.';

ALTER TABLE public.login_otp_codes ENABLE ROW LEVEL SECURITY;

-- Service role only (app uses admin client). No anon/authenticated policies for OTP rows.
REVOKE ALL ON TABLE public.login_otp_codes FROM anon;
REVOKE ALL ON TABLE public.login_otp_codes FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.login_otp_codes TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Auth request rate-limit log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auth_request_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  kind text NOT NULL,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_request_log_email_kind_idx
  ON public.auth_request_log (lower(email), kind, created_at DESC);

CREATE INDEX IF NOT EXISTS auth_request_log_ip_kind_idx
  ON public.auth_request_log (ip, kind, created_at DESC);

COMMENT ON TABLE public.auth_request_log IS
  'Rate-limit ledger for OTP send/verify (destination stored in email column).';

ALTER TABLE public.auth_request_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.auth_request_log FROM anon;
REVOKE ALL ON TABLE public.auth_request_log FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.auth_request_log TO service_role;

-- ---------------------------------------------------------------------------
-- 5. Revocable portal sessions (enables 6-month stay + sign out everywhere)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  user_agent text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_sessions_user_id_idx ON public.user_sessions (user_id);
CREATE INDEX IF NOT EXISTS user_sessions_expires_at_idx ON public.user_sessions (expires_at);

COMMENT ON TABLE public.user_sessions IS
  'Server-side sessions for OTP (and optional password) logins; revoke_at enables sign-out-everywhere.';

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_sessions FROM anon;
REVOKE ALL ON TABLE public.user_sessions FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_sessions TO service_role;

-- ---------------------------------------------------------------------------
-- 6. Report cadence: calendar cadences (biweekly default). per_job kept in CHECK
-- for early seeds only; product UI no longer offers job-start / weekly roll-up.
-- ---------------------------------------------------------------------------
ALTER TABLE public.compliance_settings
  DROP CONSTRAINT IF EXISTS compliance_settings_report_cadence_check;

ALTER TABLE public.compliance_settings
  ADD CONSTRAINT compliance_settings_report_cadence_check
  CHECK (report_cadence IN ('biweekly', 'weekly', 'monthly', 'per_job'));

COMMENT ON COLUMN public.compliance_settings.report_cadence IS
  'Report cadence: biweekly (default), weekly, or monthly. Missed reminders follow this cadence.';
