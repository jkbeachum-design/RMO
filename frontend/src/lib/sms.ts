/**
 * SMS provider for RMO phone OTP.
 * Same Twilio env names as Beachum Construction portal:
 * TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER (default shop line).
 */

export type SmsSendResult = { ok: true } | { ok: false; error: string };

export type SmsProvider = {
  name: string;
  isConfigured: () => boolean;
  send: (opts: { toE164: string; body: string }) => Promise<SmsSendResult>;
};

function env(name: string): string {
  return (process.env[name] || '').trim();
}

/** Default Twilio From — Beachum shop toll-free (verification may still be pending). */
export const DEFAULT_SHOP_SMS_E164 = '+18669581776';

export function getTwilioFromNumber(): string {
  return env('TWILIO_FROM_NUMBER') || DEFAULT_SHOP_SMS_E164;
}

export function createTwilioSmsProvider(): SmsProvider {
  return {
    name: 'twilio',
    isConfigured() {
      return Boolean(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN'));
    },
    async send({ toE164, body }) {
      const sid = env('TWILIO_ACCOUNT_SID');
      const token = env('TWILIO_AUTH_TOKEN');
      const from = getTwilioFromNumber();
      if (!sid || !token) {
        return { ok: false, error: 'Twilio is not configured' };
      }
      const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
      const auth = Buffer.from(`${sid}:${token}`).toString('base64');
      const params = new URLSearchParams({
        To: toE164,
        From: from,
        Body: body
      });
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: params.toString()
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          console.error('[rmo sms] Twilio error', res.status, text.slice(0, 400));
          return { ok: false, error: 'SMS send failed' };
        }
        return { ok: true };
      } catch (err) {
        console.error('[rmo sms] Twilio request failed', err);
        return { ok: false, error: 'SMS send failed' };
      }
    }
  };
}

/**
 * True when it is safe to surface the OTP in the API response for preview/dev.
 * Never on Vercel production.
 */
export function canRevealOtpInResponse(): boolean {
  if (process.env.VERCEL_ENV === 'production') return false;
  if (env('RMO_OTP_DEV_REVEAL') === '1' || env('PORTAL_OTP_DEV_REVEAL') === '1') return true;
  if (process.env.VERCEL_ENV === 'preview') return true;
  if (process.env.NODE_ENV !== 'production') return true;
  return false;
}

export function isSmsConfigured(): boolean {
  return createTwilioSmsProvider().isConfigured();
}

export async function sendRmoSms(opts: {
  toE164: string;
  body: string;
}): Promise<SmsSendResult> {
  const provider = createTwilioSmsProvider();
  if (!provider.isConfigured()) {
    return { ok: false, error: 'SMS provider is not configured' };
  }
  return provider.send(opts);
}
