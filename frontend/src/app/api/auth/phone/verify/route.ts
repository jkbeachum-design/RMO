import { NextResponse } from 'next/server';
import {
  COMPLIANCE_PHONE,
  SESSION_COOKIE,
  issueRevocableSession
} from '@/lib/auth';
import { checkAuthRateLimit } from '@/lib/authRateLimit';
import { loadMemberships, membershipLicenseIds } from '@/lib/access';
import { buildSessionUser } from '@/lib/authSession';
import {
  LOGIN_OTP_SESSION_DAYS,
  accountRoleFromUser,
  verifyLoginOtp
} from '@/lib/loginOtp';
import { normalizePhoneE164 } from '@/lib/phone';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  let body: { phone?: string; code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const phoneE164 = normalizePhoneE164(body.phone || '');
  const code = (body.code || '').trim();
  if (!phoneE164 || !code) {
    return NextResponse.json({ error: 'Phone and code required' }, { status: 400 });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  const limit = await checkAuthRateLimit({
    destination: phoneE164,
    kind: 'phone_otp_verify',
    ip,
    maxPerHour: 30,
    maxPerHourPerIp: 60
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }

  const result = await verifyLoginOtp('phone', phoneE164, code);
  if (!result.ok) {
    const message =
      result.reason === 'locked'
        ? 'Too many incorrect codes. Try again in about 15 minutes.'
        : result.reason === 'expired'
          ? 'That code expired. Request a new one.'
          : 'Incorrect code. Try again.';
    return NextResponse.json({ error: message }, { status: 401 });
  }

  const memberships = await loadMemberships(result.user.id);
  const licenseIds = membershipLicenseIds(memberships);
  if (!licenseIds.length) {
    return NextResponse.json(
      { error: 'No company memberships for this account. Contact your RMO admin.' },
      { status: 403 }
    );
  }

  const sessionUser = buildSessionUser({
    userId: result.user.id,
    email: result.user.user_email,
    name: result.user.user_name || result.user.user_email,
    accountRole: accountRoleFromUser(result.user),
    memberships
  });

  const issued = await issueRevocableSession(sessionUser, {
    days: LOGIN_OTP_SESSION_DAYS,
    userAgent: req.headers.get('user-agent')
  });

  const res = NextResponse.json({
    ok: true,
    user: {
      email: issued.user.email,
      name: issued.user.name,
      mode: issued.user.mode,
      role: issued.user.role,
      licenseIds: issued.user.licenseIds
    },
    compliancePhone: COMPLIANCE_PHONE,
    sessionDays: LOGIN_OTP_SESSION_DAYS
  });

  res.cookies.set(SESSION_COOKIE, issued.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: issued.maxAgeSec
  });

  return res;
}
