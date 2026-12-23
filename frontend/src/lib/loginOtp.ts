import { createHash, randomInt } from 'crypto';
import { getSupabaseAdmin } from './supabase';
import { canRevealOtpInResponse } from './sms';
import type { UserRole } from './types';

export const LOGIN_OTP_TTL_MS = 10 * 60_000;
export const LOGIN_OTP_MAX_ATTEMPTS = 5;
export const LOGIN_OTP_LOCK_MS = 15 * 60_000;
/** Phone/email OTP sessions: ~6 months (matches Beachum portal). */
export const LOGIN_OTP_SESSION_DAYS = 180;

export const PHONE_OTP_GENERIC_MESSAGE =
  'If that number is on file, a text with a 6-digit code is on its way. It expires in about 10 minutes. If you do not get a text, use email code below.';

export const EMAIL_OTP_GENERIC_MESSAGE =
  'If that email is on file, a 6-digit code is on its way. It expires in about 10 minutes.';

export type OtpChannel = 'phone' | 'email';

export type OtpUserRow = {
  id: string;
  user_email: string;
  user_name: string;
  role: string | null;
  is_active: boolean | null;
  phone_e164: string | null;
};

export function hashOtpCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

function newOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export async function findUserByPhoneE164(phoneE164: string): Promise<OtpUserRow | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('id, user_email, user_name, role, is_active, phone_e164')
    .eq('phone_e164', phoneE164)
    .maybeSingle();
  if (error || !data) return null;
  return data as OtpUserRow;
}

export async function findActiveUserByEmail(email: string): Promise<OtpUserRow | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('id, user_email, user_name, role, is_active, phone_e164')
    .ilike('user_email', email.trim().toLowerCase())
    .maybeSingle();
  if (error || !data) return null;
  return data as OtpUserRow;
}

export async function createLoginOtp(
  channel: OtpChannel,
  destination: string
): Promise<{
  matched: boolean;
  code?: string;
  user?: OtpUserRow;
  revealAllowed: boolean;
}> {
  const revealAllowed = canRevealOtpInResponse();
  const dest = channel === 'email' ? destination.trim().toLowerCase() : destination;
  const user =
    channel === 'phone' ? await findUserByPhoneE164(dest) : await findActiveUserByEmail(dest);

  if (!user || user.is_active === false) {
    return { matched: false, revealAllowed };
  }

  const code = newOtpCode();
  const codeHash = hashOtpCode(code);
  const expires = new Date(Date.now() + LOGIN_OTP_TTL_MS).toISOString();
  const supabase = getSupabaseAdmin();

  // Invalidate prior unused codes for this destination.
  await supabase
    .from('login_otp_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('channel', channel)
    .eq('destination', dest)
    .is('used_at', null);

  const { error } = await supabase.from('login_otp_codes').insert([
    {
      channel,
      destination: dest,
      code_hash: codeHash,
      expires_at: expires
    }
  ]);

  if (error) {
    console.error('[login otp] insert failed', error.message);
    return { matched: false, revealAllowed };
  }

  return { matched: true, code, user, revealAllowed };
}

export type VerifyLoginOtpResult =
  | { ok: true; user: OtpUserRow }
  | { ok: false; reason: 'invalid' | 'locked' | 'expired' | 'rate' };

export async function verifyLoginOtp(
  channel: OtpChannel,
  destination: string,
  code: string
): Promise<VerifyLoginOtpResult> {
  const trimmed = (code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(trimmed)) {
    return { ok: false, reason: 'invalid' };
  }

  const dest = channel === 'email' ? destination.trim().toLowerCase() : destination;
  const user =
    channel === 'phone' ? await findUserByPhoneE164(dest) : await findActiveUserByEmail(dest);
  if (!user || user.is_active === false) {
    return { ok: false, reason: 'invalid' };
  }

  const supabase = getSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from('login_otp_codes')
    .select('id, code_hash, expires_at, used_at, attempt_count, locked_until')
    .eq('channel', channel)
    .eq('destination', dest)
    .is('used_at', null)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error || !rows?.length) {
    return { ok: false, reason: 'invalid' };
  }

  const row = rows[0] as {
    id: string;
    code_hash: string;
    expires_at: string;
    used_at: string | null;
    attempt_count: number;
    locked_until: string | null;
  };

  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    return { ok: false, reason: 'locked' };
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await supabase
      .from('login_otp_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', row.id);
    return { ok: false, reason: 'expired' };
  }

  const ok = hashOtpCode(trimmed) === row.code_hash;
  if (!ok) {
    const attempts = (row.attempt_count || 0) + 1;
    if (attempts >= LOGIN_OTP_MAX_ATTEMPTS) {
      const lockedUntil = new Date(Date.now() + LOGIN_OTP_LOCK_MS).toISOString();
      await supabase
        .from('login_otp_codes')
        .update({
          attempt_count: attempts,
          locked_until: lockedUntil,
          used_at: new Date().toISOString()
        })
        .eq('id', row.id);
      return { ok: false, reason: 'locked' };
    }
    await supabase
      .from('login_otp_codes')
      .update({ attempt_count: attempts })
      .eq('id', row.id);
    return { ok: false, reason: 'invalid' };
  }

  await supabase
    .from('login_otp_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', row.id);

  return { ok: true, user };
}

export function accountRoleFromUser(user: OtpUserRow): UserRole {
  const r = String(user.role || 'OPERATOR').toUpperCase();
  if (r === 'RMO' || r === 'ADMIN' || r === 'PM' || r === 'FOREMAN' || r === 'OPERATOR') {
    return r;
  }
  return 'OPERATOR';
}
