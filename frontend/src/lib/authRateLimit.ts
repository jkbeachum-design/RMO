import { getSupabaseAdmin } from './supabase';

/** Returns true if allowed, false if over limit. Destination stored in email column. */
export async function checkAuthRateLimit(opts: {
  destination: string;
  kind: string;
  ip?: string | null;
  maxPerHour?: number;
  maxPerHourPerIp?: number;
}): Promise<{ allowed: boolean; remaining: number }> {
  const max = opts.maxPerHour ?? 5;
  const supabase = getSupabaseAdmin();
  const destination = opts.destination.trim().toLowerCase();
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { count, error } = await supabase
    .from('auth_request_log')
    .select('id', { count: 'exact', head: true })
    .ilike('email', destination)
    .eq('kind', opts.kind)
    .gt('created_at', since);

  if (error) {
    console.error('[auth rate limit] count failed', error.message);
    // Fail open when migration 016 is not applied yet (missing table / schema cache).
    if (
      /does not exist|relation|schema cache|could not find the table/i.test(error.message)
    ) {
      return { allowed: true, remaining: max };
    }
    // Prefer allowing login over a hard lock when Supabase is briefly unhappy.
    return { allowed: true, remaining: max };
  }

  if ((count || 0) >= max) {
    return { allowed: false, remaining: 0 };
  }

  if (opts.maxPerHourPerIp && opts.ip) {
    const { count: ipCount, error: ipErr } = await supabase
      .from('auth_request_log')
      .select('id', { count: 'exact', head: true })
      .eq('ip', opts.ip)
      .eq('kind', opts.kind)
      .gt('created_at', since);
    if (ipErr) {
      console.error('[auth rate limit] ip count failed', ipErr.message);
    } else if ((ipCount || 0) >= opts.maxPerHourPerIp) {
      return { allowed: false, remaining: 0 };
    }
  }

  const { error: insertErr } = await supabase.from('auth_request_log').insert([
    {
      email: destination,
      kind: opts.kind,
      ip: opts.ip || null
    }
  ]);
  if (insertErr && !/does not exist|relation/i.test(insertErr.message)) {
    console.error('[auth rate limit] insert failed', insertErr.message);
  }

  return { allowed: true, remaining: Math.max(0, max - (count || 0) - 1) };
}
