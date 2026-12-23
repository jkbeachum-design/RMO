/**
 * Biweekly CEO report shape (Imperia / Vanguard default).
 * One cadence report lists every active + newly signed job; each job needs
 * a one-line touch note or a photo; problems are reported at form level.
 */

export type JobTouchKind = 'site_visit' | 'photo_review' | '';

export type ReportProblems = {
  complaints: boolean;
  injuries: boolean;
  nonpayment: boolean;
  failed_inspections: boolean;
  details: string;
};

export const EMPTY_REPORT_PROBLEMS: ReportProblems = {
  complaints: false,
  injuries: false,
  nonpayment: false,
  failed_inspections: false,
  details: ''
};

export function normalizeReportProblems(
  raw?: Partial<ReportProblems> | null
): ReportProblems {
  return {
    complaints: Boolean(raw?.complaints),
    injuries: Boolean(raw?.injuries),
    nonpayment: Boolean(raw?.nonpayment),
    failed_inspections: Boolean(raw?.failed_inspections),
    details: String(raw?.details || '').trim()
  };
}

export function jobHasTouch(input: {
  touchNote?: string | null;
  hasPhoto?: boolean;
}): boolean {
  return Boolean(String(input.touchNote || '').trim()) || Boolean(input.hasPhoto);
}

/** Active / on-hold / unset status = include on the biweekly roll-up. */
export function isReportableJobStatus(status?: string | null): boolean {
  const s = String(status || 'ACTIVE').toUpperCase();
  return s !== 'COMPLETED' && s !== 'CLOSED' && s !== 'CANCELLED';
}

export function problemsHaveAny(p: ReportProblems): boolean {
  return (
    p.complaints ||
    p.injuries ||
    p.nonpayment ||
    p.failed_inspections ||
    Boolean(p.details.trim())
  );
}
