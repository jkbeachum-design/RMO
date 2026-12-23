import { NextResponse } from 'next/server';
import { checkAuthRateLimit } from '@/lib/authRateLimit';
import {
  EMAIL_OTP_GENERIC_MESSAGE,
  createLoginOtp
} from '@/lib/loginOtp';
import { canRevealOtpInResponse } from '@/lib/sms';
import { isEmailOtpConfigured, sendLoginOtpEmail } from '@/lib/otpEmail';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const email = String(body.email || '')
    .trim()
    .toLowerCase();
  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  const limit = await checkAuthRateLimit({
    destination: email,
    kind: 'email_otp_send',
    ip,
    maxPerHour: 5,
    maxPerHourPerIp: 20
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }

  if (!isEmailOtpConfigured()) {
    return NextResponse.json(
      {
        error:
          'Email codes are not configured yet (RESEND_API_KEY). Use phone login or password for now.'
      },
      { status: 503 }
    );
  }

  const created = await createLoginOtp('email', email);

  if (created.matched && created.code) {
    const sent = await sendLoginOtpEmail({ to: email, code: created.code });
    if (!sent.ok) {
      console.error('[email otp] send failed');
    }
  }

  const payload: Record<string, unknown> = {
    message: EMAIL_OTP_GENERIC_MESSAGE
  };
  if (canRevealOtpInResponse() && created.code) {
    payload.devCode = created.code;
    payload.devNote =
      'Preview/dev only: code shown for testing. Never returned in production.';
  }

  return NextResponse.json(payload);
}
