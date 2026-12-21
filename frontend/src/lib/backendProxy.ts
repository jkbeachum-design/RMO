/**
 * Server-only helpers for the trusted Next.js → Express proxy.
 * Operator browsers never see RETELL_WEBHOOK_SECRET; only these routes attach it.
 */

export function getBackendBaseUrl(): string | null {
  const url = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!url || !String(url).trim()) return null;
  return String(url).replace(/\/$/, '');
}

/** Shared secret for Express verifyRetellWebhook (RETELL_WEBHOOK_SECRET, else RETELL_API_KEY). */
export function getBackendProxySecret(): string | null {
  const secret = process.env.RETELL_WEBHOOK_SECRET || process.env.RETELL_API_KEY || '';
  return secret.trim() ? secret.trim() : null;
}

export function backendAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const secret = getBackendProxySecret();
  if (!secret) {
    throw new Error('RETELL_WEBHOOK_SECRET (or RETELL_API_KEY) is required to call the Express backend');
  }
  return {
    ...extra,
    Authorization: `Bearer ${secret}`,
    'x-retell-signature': secret
  };
}
