import { NextResponse } from 'next/server';
import { getSession, SESSION_COOKIE } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function POST() {
  const session = getSession();
  // Revoke only this device's server session (sid). Use Team → Sign out everywhere for all devices.
  if (session?.sid) {
    try {
      await getSupabaseAdmin()
        .from('user_sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', session.sid)
        .is('revoked_at', null);
    } catch {
      /* ignore */
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    path: '/',
    maxAge: 0
  });
  return res;
}
