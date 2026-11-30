/**
 * Central allowlist/blocklist for outbound alert email & SMS.
 * Self-contained copy for Next.js (Vercel rootDirectory=frontend).
 * Keep behavior identical to repo-root `src/alertRecipients.js`.
 *
 * Safety defaults for pilot testing:
 * - ERICJ379@gmail.com is always blocklisted (any case), even if env unset
 * - When ALERT_EMAIL_ALLOWLIST is set, ONLY those addresses may receive mail
 */

/** Hard-coded pilot safety — never email Eric during testing */
export const DEFAULT_ALERT_EMAIL_BLOCKLIST: readonly string[] = Object.freeze([
  'ericj379@gmail.com'
]);

/**
 * Notification address overrides (login email -> where notifications go).
 * Eric (Vanguard #1160775) logs in with either address; every RMO email goes
 * to his work address only (approved by Jonathan 2026-11-30).
 * Env ALERT_EMAIL_REDIRECTS ("from=to,from2=to2") adds more.
 */
export const DEFAULT_ALERT_EMAIL_REDIRECTS: Readonly<Record<string, string>> = Object.freeze({
  'ericj379@gmail.com': 'eric@vanguardsvc.com'
});

export function parseCsvEnv(value: string | undefined | null): string[] {
  if (value == null || !String(value).trim()) return [];
  return String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function normalizeEmail(email: string): string {
  return String(email || '')
    .trim()
    .toLowerCase();
}

export function normalizePhone(phone: string): string {
  return String(phone || '')
    .trim()
    .replace(/[^\d+]/g, '');
}

function emailRedirects(env: NodeJS.ProcessEnv = process.env): Map<string, string> {
  const map = new Map<string, string>(Object.entries(DEFAULT_ALERT_EMAIL_REDIRECTS));
  for (const pair of parseCsvEnv(env.ALERT_EMAIL_REDIRECTS)) {
    const [from, to] = pair.split('=').map(normalizeEmail);
    if (from && to) map.set(from, to);
  }
  return map;
}

/** Resolve the address notifications should go to for a stored/login email. */
export function resolveNotificationEmail(
  email: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): string {
  const e = normalizeEmail(email || '');
  if (!e) return '';
  return emailRedirects(env).get(e) || e;
}

function emailBlocklist(env: NodeJS.ProcessEnv = process.env): string[] {
  const fromEnv = parseCsvEnv(env.ALERT_EMAIL_BLOCKLIST).map(normalizeEmail);
  return Array.from(new Set(DEFAULT_ALERT_EMAIL_BLOCKLIST.concat(fromEnv)));
}

function emailAllowlist(env: NodeJS.ProcessEnv = process.env): string[] {
  return parseCsvEnv(env.ALERT_EMAIL_ALLOWLIST).map(normalizeEmail);
}

function phoneBlocklist(env: NodeJS.ProcessEnv = process.env): string[] {
  return parseCsvEnv(env.ALERT_PHONE_BLOCKLIST).map(normalizePhone);
}

function phoneAllowlist(env: NodeJS.ProcessEnv = process.env): string[] {
  return parseCsvEnv(env.ALERT_PHONE_ALLOWLIST).map(normalizePhone);
}

function toList(value: Iterable<string> | string | null | undefined): string[] {
  if (Array.isArray(value)) return value;
  if (value == null || value === '') return [];
  if (typeof value === 'string') return value.split(',');
  return Array.from(value);
}

/**
 * Filter outbound email recipients.
 * Blocklist always applies (includes hard-coded Eric). When allowlist is
 * non-empty, only allowlisted addresses pass.
 */
export function filterAlertEmails(
  emails: Iterable<string> | string | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): string[] {
  const raw = toList(emails);
  const allow = emailAllowlist(env);
  const block = new Set(emailBlocklist(env));
  const allowSet = allow.length > 0 ? new Set(allow) : null;
  const out: string[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    const email = resolveNotificationEmail(item, env);
    if (!email || seen.has(email)) continue;
    seen.add(email);

    if (block.has(email)) {
      console.log(`ALERT recipient blocked: ${email} (blocklist)`);
      continue;
    }
    if (allowSet && !allowSet.has(email)) {
      console.log(`ALERT recipient blocked: ${email} (allowlist)`);
      continue;
    }
    out.push(email);
  }

  return out;
}

/**
 * Operator required-report reminder emails (due_soon / past_due only).
 * Skips the RMO alert allowlist so CEOs can be emailed. Redirects (Eric gmail
 * -> work) apply first; hard-coded + env blocklists still apply, so
 * ericj379@gmail.com never gets mail.
 * Do NOT use for digests, critical flags, or ntfy report alerts.
 */
export function filterOperatorReminderEmails(
  emails: Iterable<string> | string | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): string[] {
  const raw = toList(emails);
  const envBlock = new Set(
    parseCsvEnv(env.ALERT_EMAIL_BLOCKLIST).map(normalizeEmail).concat(DEFAULT_ALERT_EMAIL_BLOCKLIST.map(normalizeEmail))
  );
  const out: string[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    const email = resolveNotificationEmail(item, env);
    if (!email || seen.has(email)) continue;
    seen.add(email);
    if (envBlock.has(email)) {
      console.log(`OPERATOR reminder blocked: ${email} (blocklist)`);
      continue;
    }
    out.push(email);
  }

  return out;
}

/**
 * Filter outbound SMS recipients.
 * When ALERT_PHONE_ALLOWLIST is set, only those numbers may be texted.
 * Blocklist always applies. Unknown / empty entries are dropped.
 */
export function filterAlertPhones(
  phones: Iterable<string> | string | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): string[] {
  const raw = toList(phones);
  const allow = phoneAllowlist(env);
  const block = new Set(phoneBlocklist(env));
  const allowSet = allow.length > 0 ? new Set(allow) : null;
  const out: string[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    const trimmed = String(item || '').trim();
    if (!trimmed) continue;
    const key = normalizePhone(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    if (block.has(key)) {
      console.log(`ALERT SMS recipient blocked: ${trimmed} (blocklist)`);
      continue;
    }
    if (allowSet && !allowSet.has(key)) {
      console.log(`ALERT SMS recipient blocked: ${trimmed} (allowlist)`);
      continue;
    }
    out.push(trimmed);
  }

  return out;
}

export function filterAlertRecipients(
  contacts: {
    emails?: Iterable<string> | string | null;
    phones?: Iterable<string> | string | null;
  },
  env: NodeJS.ProcessEnv = process.env
): { emails: string[]; phones: string[] } {
  return {
    emails: filterAlertEmails(contacts?.emails, env),
    phones: filterAlertPhones(contacts?.phones, env)
  };
}
