/**
 * Normalize a US-centric mobile input to E.164 (+1…), or null if invalid.
 * Matches Beachum Construction portal (jkbeachum-design/beachum-construction-site).
 */
export function normalizePhoneE164(input: string): string | null {
  const raw = (input || '').trim();
  if (!raw) return null;

  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  let national = digits;
  if (digits.length === 11 && digits.startsWith('1')) {
    national = digits.slice(1);
  } else if (digits.length === 10) {
    national = digits;
  } else if (raw.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  } else {
    return null;
  }

  if (national.length !== 10) return null;
  if (/^[01]/.test(national) || /^[2-9]\d{2}[01]/.test(national)) return null;

  return `+1${national}`;
}

/** Display form for admin UI, e.g. (916) 555-1212. */
export function formatPhoneDisplay(e164: string | null | undefined): string {
  if (!e164) return '';
  const digits = e164.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    const n = digits.slice(1);
    return `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`;
  }
  return e164;
}

/** Mask for logs / UI: +1•••••1212 */
export function maskPhoneE164(e164: string): string {
  const d = e164.replace(/\D/g, '');
  if (d.length < 4) return '••••';
  return `+${d.slice(0, Math.max(1, d.length - 10))}•••••${d.slice(-4)}`;
}
