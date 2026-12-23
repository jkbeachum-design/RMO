import { NextResponse } from 'next/server';
import { getSession, refreshSessionMemberships } from '@/lib/auth';
import { canManageLicenseTeam, loadMemberships } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabase';
import { revokeAllSessionsForUser } from '@/lib/userSessions';

/**
 * RMO/ADMIN: sign a team member out everywhere (revokes user_sessions).
 * Body: { userId: string, licenseId?: string }
 */
export async function POST(req: Request) {
  const session = getSession();
  if (!session || session.mode !== 'RMO') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const live = await refreshSessionMemberships(session);
  if (!live.licenseIds.length) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const targetUserId = String(body.userId || '').trim();
  if (!targetUserId) {
    return NextResponse.json({ error: 'userId required' }, { status: 400 });
  }

  const memberships = await loadMemberships(live.userId);
  const licenseId = String(body.licenseId || live.licenseIds[0] || '').trim();
  if (!canManageLicenseTeam(memberships, licenseId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Target must share this license (do not revoke random users).
  const supabase = getSupabaseAdmin();
  const { data: link } = await supabase
    .from('user_licenses')
    .select('id')
    .eq('user_id', targetUserId)
    .eq('license_id', licenseId)
    .limit(1)
    .maybeSingle();

  if (!link) {
    return NextResponse.json({ error: 'User is not on this company' }, { status: 404 });
  }

  const revoked = await revokeAllSessionsForUser(targetUserId);
  return NextResponse.json({ ok: true, revoked });
}
