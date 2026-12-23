/** Default + merge helpers for configurable compliance rules. */

export type ReportCadence = 'biweekly' | 'weekly' | 'monthly' | 'per_job';

export type ComplianceSettings = {
  contract_value_threshold: number;
  permit_required_above: number;
  min_trades_for_b_general: number;
  flag_unverified_subs: boolean;
  flag_expired_coi: boolean;
  flag_workers_comp_exempt_crew: boolean;
  flag_scope_mismatch: boolean;
  flag_missing_permit: boolean;
  low_involvement_days: number;
  digest_enabled: boolean;
  digest_hour_pt: number;
  alert_email?: string | null;
  alert_phone?: string | null;
  /** Required CEO report reminders (digest cron). */
  reminder_enabled: boolean;
  report_cadence: ReportCadence;
  /** JS weekday 0=Sun … 4=Thu */
  report_due_weekday: number;
  /** First cadence due date (YYYY-MM-DD, Pacific). */
  report_anchor_date: string;
};

export const DEFAULT_COMPLIANCE_SETTINGS: ComplianceSettings = {
  contract_value_threshold: 10000,
  permit_required_above: 10000,
  min_trades_for_b_general: 3,
  flag_unverified_subs: true,
  flag_expired_coi: true,
  flag_workers_comp_exempt_crew: true,
  flag_scope_mismatch: true,
  flag_missing_permit: true,
  low_involvement_days: 14,
  digest_enabled: true,
  digest_hour_pt: 7,
  alert_email: null,
  alert_phone: null,
  reminder_enabled: false,
  report_cadence: 'biweekly',
  report_due_weekday: 4,
  report_anchor_date: '2026-10-22'
};

export function mergeComplianceSettings(
  partial?: Partial<ComplianceSettings> | null
): ComplianceSettings {
  return { ...DEFAULT_COMPLIANCE_SETTINGS, ...(partial || {}) };
}

/**
 * Whole UTC calendar days between two timestamps.
 * Partial days do not count: same UTC date → 0; Sep 5 00:00Z → Sep 12 12:00Z → 7.
 * Uses UTC midnights so results are timezone-stable (local setHours was wrong in PT).
 */
export function daysSince(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const msPerDay = 24 * 60 * 60 * 1000;
  const a = Date.UTC(then.getUTCFullYear(), then.getUTCMonth(), then.getUTCDate());
  const b = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.floor((b - a) / msPerDay);
}

export function isLowInvolvement(
  lastActivityAt: string | null | undefined,
  thresholdDays: number,
  now: Date = new Date()
): boolean {
  const days = daysSince(lastActivityAt, now);
  if (days == null) return true; // never any activity = low involvement
  return days >= thresholdDays;
}
