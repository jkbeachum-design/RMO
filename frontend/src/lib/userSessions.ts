import { createHash, randomBytes } from 'crypto';
import { getSupabaseAdmin } from './supabase';

function b64url(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/** Opaque filler stored as token_hash (cookie carries HMAC with sid, not this value). */
function newSessionMarker(): string {
  return createHash('sha256').update(b64url(randomBytes(32))).digest('hex');
}

export async function createUserSession(opts: {
  userId: string;
  days: number;
  userAgent?: string | null;
}): Promise<{ sessionId: string; expires: Date } | null> {
  const supabase = getSupabaseAdmin();
  const expires = new Date(Date.now() + opts.days * 86400_000);

  const { data, error } = await supabase
    .from('user_sessions')
    .insert([
      {
        user_id: opts.userId,
        token_hash: newSessionMarker(),
        expires_at: expires.toISOString(),
        user_agent: opts.userAgent || null
      }
    ])
    .select('id')
    .single();

  if (error || !data) {
    console.error('[user sessions] create failed', error?.message);
    return null;
  }

  return { sessionId: data.id as string, expires };
}

export async function isUserSessionActive(sessionId: string): Promise<boolean> {
  if (!sessionId) return false;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('user_sessions')
    .select('id, revoked_at, expires_at')
    .eq('id', sessionId)
    .maybeSingle();

  if (error) {
    // Migration not applied yet — do not lock everyone out.
    if (/does not exist|relation/i.test(error.message)) return true;
    console.error('[user sessions] lookup failed', error.message);
    return false;
  }
  if (!data || data.revoked_at) return false;
  if (new Date(data.expires_at as string).getTime() <= Date.now()) return false;

  void supabase
    .from('user_sessions')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', sessionId);

  return true;
}

export async function revokeAllSessionsForUser(userId: string): Promise<number> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('user_sessions')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('revoked_at', null)
    .select('id');
  if (error) {
    console.error('[user sessions] revoke-all failed', error.message);
    return 0;
  }
  return data?.length || 0;
}
