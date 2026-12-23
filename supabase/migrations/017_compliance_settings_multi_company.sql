-- Allow one compliance_settings row per company when the same RMO saves rules
-- for Beachum, Vanguard, and Imperia. UNIQUE (user_id) blocked a second company.
-- Keep per-user defaults (license_id IS NULL) unique on user_id.

ALTER TABLE public.compliance_settings
  DROP CONSTRAINT IF EXISTS compliance_settings_user_id_key;

-- Some Postgres versions name the unique constraint from the column list differently
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.compliance_settings'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) ILIKE '%(user_id)%'
      AND pg_get_constraintdef(oid) NOT ILIKE '%license_id%'
  ) THEN
    EXECUTE (
      SELECT format('ALTER TABLE public.compliance_settings DROP CONSTRAINT %I', conname)
      FROM pg_constraint
      WHERE conrelid = 'public.compliance_settings'::regclass
        AND contype = 'u'
        AND pg_get_constraintdef(oid) ILIKE '%(user_id)%'
        AND pg_get_constraintdef(oid) NOT ILIKE '%license_id%'
      LIMIT 1
    );
  END IF;
END $$;

DROP INDEX IF EXISTS public.compliance_settings_user_id_idx;

CREATE UNIQUE INDEX IF NOT EXISTS compliance_settings_user_defaults_uidx
  ON public.compliance_settings (user_id)
  WHERE license_id IS NULL AND user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS compliance_settings_user_id_idx
  ON public.compliance_settings (user_id);

COMMENT ON TABLE public.compliance_settings IS
  'Per-license rule thresholds and digest/reminder preferences (UNIQUE license_id). Optional user-default rows use license_id NULL with a partial unique on user_id.';
