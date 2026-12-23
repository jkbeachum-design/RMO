import { NextResponse } from 'next/server';
import { checkAuthRateLimit } from '@/lib/authRateLimit';
import {
  PHONE_OTP_GENERIC_MESSAGE,
  createLoginOtp
} from '@/lib/loginOtp';
import { normalizePhoneE164 } from '@/lib/phone';
import { canRevealOtpInResponse, isSmsConfigured, sendRmoSms } from '@/lib/sms';
import { isEmailOtpConfigured, sendLoginOtpEmail } from '@/lib/otpEmail';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  let body: { phone?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const phoneE164 = normalizePhoneE164(body.phone || '');
  if (!phoneE164) {
    return NextResponse.json(
      { error: 'Enter a valid US mobile number' },
      { status: 400 }
    );
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  const limit = await checkAuthRateLimit({
    destination: phoneE164,
    kind: 'phone_otp_send',
    ip,
    maxPerHour: 5,
    maxPerHourPerIp: 20
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }

  const created = await createLoginOtp('phone', phoneE164);
  let smsOk = false;
  let emailFallbackQueued = false;

  if (created.matched && created.user && created.code) {
    const code = created.code;
    if (isSmsConfigured()) {
      const sent = await sendRmoSms({
        toE164: phoneE164,
        body: `RMO Compliance code: ${code}. Expires in 10 minutes.`
      });
      smsOk = sent.ok;
      if (!sent.ok) {
        console.error('[phone otp] SMS failed — offering email fallback');
      }
    }

    // If SMS is not configured or failed, also email the code when possible.
    if ((!isSmsConfigured() || !smsOk) && isEmailOtpConfigured() && created.user.user_email) {
      const emailed = await sendLoginOtpEmail({
        to: created.user.user_email,
        code
      });
      emailFallbackQueued = emailed.ok;
    }
  }

  const payload: Record<string, unknown> = {
    message: PHONE_OTP_GENERIC_MESSAGE,
    smsConfigured: isSmsConfigured(),
    emailFallbackAvailable: isEmailOtpConfigured(),
    emailFallbackQueued
  };
  if (canRevealOtpInResponse() && created.code) {
    payload.devCode = created.code;
    payload.devNote =
      'Preview/dev only: code shown because SMS may be unset. Never returned in production.';
  }

  return NextResponse.json(payload);
}
