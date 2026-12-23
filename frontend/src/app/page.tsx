'use client';

import { FormEvent, Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

const LOGIN_TIMEOUT_MS = 15000;

type LoginMode = 'phone' | 'email' | 'password';

type LoginResponse = {
  error?: string;
  message?: string;
  user?: { mode?: string; licenseIds?: string[] };
  devCode?: string;
  emailFallbackQueued?: boolean;
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<LoginMode>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  function goAfterLogin(data: LoginResponse) {
    void import('@/lib/activity')
      .then(({ logActivity }) => {
        const licenseIds = (data.user?.licenseIds || []) as string[];
        void logActivity({
          event: 'sign_in',
          licenseId: licenseIds[0] || null,
          path: '/'
        });
      })
      .catch(() => undefined);

    setRedirecting(true);
    const dest = data.user?.mode === 'OPERATOR' ? '/operator' : '/dashboard';
    router.push(dest);
    router.refresh();
    setTimeout(() => {
      if (window.location.pathname === '/') window.location.assign(dest);
    }, 4000);
  }

  async function onRequestPhoneCode(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    setInfo('');
    setDevCode(null);
    try {
      const res = await fetch('/api/auth/phone/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
        cache: 'no-store'
      });
      const data = (await res.json()) as LoginResponse;
      if (!res.ok) throw new Error(data.error || 'Could not send code');
      setCodeSent(true);
      setInfo(
        data.emailFallbackQueued
          ? 'Text may be delayed — we also emailed a code to the address on file.'
          : data.message || 'Check your phone for a code.'
      );
      if (typeof data.devCode === 'string') {
        setDevCode(data.devCode);
        setCode(data.devCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code');
    } finally {
      setLoading(false);
    }
  }

  async function onVerifyPhone(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), LOGIN_TIMEOUT_MS);
      const res = await fetch('/api/auth/phone/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timer);
      const data = (await res.json()) as LoginResponse;
      if (!res.ok) throw new Error(data.error || 'Incorrect code');
      goAfterLogin(data);
    } catch (err) {
      const aborted = (err as { name?: string })?.name === 'AbortError';
      setError(
        aborted
          ? 'Sign-in is taking too long. Check your connection and try again.'
          : err instanceof Error
            ? err.message
            : 'Incorrect code'
      );
      setLoading(false);
    }
  }

  async function onRequestEmailCode(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    setInfo('');
    setDevCode(null);
    try {
      const res = await fetch('/api/auth/email-code/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
        cache: 'no-store'
      });
      const data = (await res.json()) as LoginResponse;
      if (!res.ok) throw new Error(data.error || 'Could not send code');
      setCodeSent(true);
      setInfo(data.message || 'Check your email for a code.');
      if (typeof data.devCode === 'string') {
        setDevCode(data.devCode);
        setCode(data.devCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code');
    } finally {
      setLoading(false);
    }
  }

  async function onVerifyEmail(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/email-code/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
        cache: 'no-store'
      });
      const data = (await res.json()) as LoginResponse;
      if (!res.ok) throw new Error(data.error || 'Incorrect code');
      goAfterLogin(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect code');
      setLoading(false);
    }
  }

  async function onPassword(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail !== email) setEmail(cleanEmail);
    setLoading(true);
    setError('');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOGIN_TIMEOUT_MS);
    let data: LoginResponse = {};

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
        cache: 'no-store',
        signal: controller.signal
      });
      try {
        data = (await res.json()) as LoginResponse;
      } catch {
        data = {};
      }
      if (!res.ok) {
        if (res.status === 401) {
          setError(
            `${data.error || 'Invalid email or password'}. Double-check the email spelling and password, then try again.`
          );
        } else {
          setError(data.error || `Sign-in failed (error ${res.status}). Please try again.`);
        }
        return;
      }
      goAfterLogin(data);
    } catch (err) {
      const aborted = (err as { name?: string })?.name === 'AbortError';
      setError(
        aborted
          ? 'Sign-in is taking too long. Check your internet connection and tap Sign in again.'
          : 'Could not reach the server. Check your internet connection and tap Sign in again.'
      );
    } finally {
      clearTimeout(timer);
      if (!redirecting) setLoading(false);
    }
  }

  function switchMode(next: LoginMode) {
    setMode(next);
    setCodeSent(false);
    setCode('');
    setDevCode(null);
    setError('');
    setInfo('');
  }

  const inputClass =
    'w-full rounded border border-white/20 bg-black/20 px-3 py-2.5 text-white outline-none focus:border-teal-300';

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 20% 20%, #1a4a4a 0%, transparent 50%), radial-gradient(ellipse at 80% 80%, #0d3330 0%, transparent 45%), linear-gradient(160deg, #0a1f1f 0%, #143636 50%, #0f2a2a 100%)'
        }}
      />
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px'
        }}
      />

      <div className="relative w-full max-w-md border border-white/10 bg-[#0f2a2a]/90 p-8 text-white shadow-2xl backdrop-blur">
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-teal-200/80">California CSLB</p>
        <h1 className="font-serif text-4xl leading-none tracking-tight">RMO Compliance</h1>
        <p className="mt-3 text-sm text-teal-100/80">
          Text a one-time code to your phone. Stays signed in on this device for about six months.
        </p>

        <div className="mt-6 flex gap-2 text-sm">
          {(
            [
              ['phone', 'Phone'],
              ['email', 'Email code'],
              ['password', 'Password']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchMode(id)}
              className={`min-h-[44px] flex-1 rounded px-3 py-2.5 ${
                mode === id
                  ? 'bg-teal-500/20 text-teal-100 ring-1 ring-teal-400/40'
                  : 'text-teal-200/60 hover:text-teal-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'phone' ? (
          <div className="mt-6 space-y-4">
            {!codeSent ? (
              <form onSubmit={onRequestPhoneCode} className="space-y-4">
                <label className="block text-sm">
                  <span className="mb-1 block text-teal-100/70">Mobile number</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(916) 555-1212"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={inputClass}
                    required
                  />
                </label>
                <p className="text-xs leading-relaxed text-teal-100/55">
                  By entering your mobile number, you agree to receive one-time sign-in codes by text
                  from RMO Compliance. Msg &amp; data rates may apply. If texts are delayed (toll-free
                  verification pending), use Email code.
                </p>
                <button
                  type="submit"
                  disabled={loading || redirecting}
                  className="w-full rounded bg-teal-500 px-4 py-2.5 text-sm font-semibold text-[#042f2e] hover:bg-teal-400 disabled:opacity-60"
                >
                  {loading ? 'Sending…' : 'Text me a code'}
                </button>
              </form>
            ) : (
              <form onSubmit={onVerifyPhone} className="space-y-4">
                <p className="text-sm text-teal-100/80">
                  Code sent to <span className="text-white">{phone}</span>
                </p>
                {devCode ? (
                  <div className="rounded border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
                    <strong>Preview / dev only:</strong> your code is{' '}
                    <code className="tracking-widest">{devCode}</code>
                  </div>
                ) : null}
                <label className="block text-sm">
                  <span className="mb-1 block text-teal-100/70">6-digit code</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={`${inputClass} text-center text-xl tracking-[0.4em]`}
                    required
                  />
                </label>
                <button
                  type="submit"
                  disabled={loading || redirecting || code.length !== 6}
                  className="w-full rounded bg-teal-500 px-4 py-2.5 text-sm font-semibold text-[#042f2e] hover:bg-teal-400 disabled:opacity-60"
                >
                  {redirecting ? 'Opening…' : loading ? 'Signing in…' : 'Sign in'}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setCodeSent(false);
                    setCode('');
                    setDevCode(null);
                    setInfo('');
                  }}
                  className="w-full text-center text-xs text-teal-300/80 underline"
                >
                  Use a different number
                </button>
              </form>
            )}
          </div>
        ) : null}

        {mode === 'email' ? (
          <div className="mt-6 space-y-4">
            {!codeSent ? (
              <form onSubmit={onRequestEmailCode} className="space-y-4">
                <label className="block text-sm">
                  <span className="mb-1 block text-teal-100/70">Email</span>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={(e) => setEmail(e.target.value.trim().toLowerCase())}
                    className={inputClass}
                    required
                  />
                </label>
                <p className="text-xs text-teal-100/55">
                  Use this if texts from the shop line are not delivering yet.
                </p>
                <button
                  type="submit"
                  disabled={loading || redirecting}
                  className="w-full rounded bg-teal-500 px-4 py-2.5 text-sm font-semibold text-[#042f2e] hover:bg-teal-400 disabled:opacity-60"
                >
                  {loading ? 'Sending…' : 'Email me a code'}
                </button>
              </form>
            ) : (
              <form onSubmit={onVerifyEmail} className="space-y-4">
                <p className="text-sm text-teal-100/80">
                  Code sent to <span className="text-white">{email}</span>
                </p>
                {devCode ? (
                  <div className="rounded border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
                    <strong>Preview / dev only:</strong> your code is{' '}
                    <code className="tracking-widest">{devCode}</code>
                  </div>
                ) : null}
                <label className="block text-sm">
                  <span className="mb-1 block text-teal-100/70">6-digit code</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={`${inputClass} text-center text-xl tracking-[0.4em]`}
                    required
                  />
                </label>
                <button
                  type="submit"
                  disabled={loading || redirecting || code.length !== 6}
                  className="w-full rounded bg-teal-500 px-4 py-2.5 text-sm font-semibold text-[#042f2e] hover:bg-teal-400 disabled:opacity-60"
                >
                  {redirecting ? 'Opening…' : loading ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )}
          </div>
        ) : null}

        {mode === 'password' ? (
          <form onSubmit={onPassword} className="mt-6 space-y-4">
            <label className="block text-sm">
              <span className="mb-1 block text-teal-100/70">Email</span>
              <input
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={(e) => setEmail(e.target.value.trim().toLowerCase())}
                autoComplete="username"
                className={inputClass}
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-teal-100/70">Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className={inputClass}
                required
              />
            </label>
            <div className="flex justify-end">
              <a href="/forgot-password" className="text-xs text-teal-300/90 underline hover:text-teal-200">
                Forgot password?
              </a>
            </div>
            <button
              type="submit"
              disabled={loading || redirecting}
              className="w-full rounded bg-teal-500 px-4 py-2.5 text-sm font-semibold text-[#042f2e] hover:bg-teal-400 disabled:opacity-60"
            >
              {redirecting ? 'Opening…' : loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 text-sm text-amber-200">
            {error}
          </p>
        ) : null}
        {info && !error ? <p className="mt-4 text-sm text-teal-200">{info}</p> : null}
        {searchParams.get('reset') === '1' ? (
          <p className="mt-4 text-sm text-teal-200">Password updated. Sign in with your new password.</p>
        ) : null}

        <p className="mt-6 text-xs text-teal-100/60">
          Access is by invitation. Your company membership decides RMO dashboard vs CEO portal — you
          do not pick at sign-in.
        </p>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0f2a2a]" />}>
      <LoginForm />
    </Suspense>
  );
}
