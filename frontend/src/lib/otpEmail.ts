/**
 * Email delivery for login OTP codes (SMS fallback when Twilio is pending).
 * Uses the same Resend env as digests/alerts.
 */

export function isEmailOtpConfigured(): boolean {
  return Boolean((process.env.RESEND_API_KEY || '').trim());
}

export async function sendLoginOtpEmail(opts: {
  to: string;
  code: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY not configured' };

  const from =
    (process.env.ALERT_FROM_EMAIL || '').trim() ||
    'RMO Compliance <onboarding@resend.dev>';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: 'Your RMO Compliance sign-in code',
        text: `Your RMO Compliance code is ${opts.code}. It expires in about 10 minutes.\n\nIf you did not request this, you can ignore this email.`
      })
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error('[otp email] Resend error', res.status, text.slice(0, 400));
      return { ok: false, error: 'Email send failed' };
    }
    return { ok: true };
  } catch (err) {
    console.error('[otp email] request failed', err);
    return { ok: false, error: 'Email send failed' };
  }
}
