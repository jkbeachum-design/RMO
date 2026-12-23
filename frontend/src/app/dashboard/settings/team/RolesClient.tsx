'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import SettingsBack from '@/components/SettingsBack';
import { displayRoleLabel } from '@/lib/labels';
import {
  ALL_ROLES,
  CAPABILITY_LABELS,
  ROLE_DEFINITIONS,
  type Capability,
  type RoleDefinition
} from '@/lib/roles';
import type { UserRole } from '@/lib/types';

type LicenseOption = {
  id: string;
  license_number?: string;
  entity_name?: string;
};

type Member = {
  id: string;
  user_id: string;
  role: UserRole;
  email?: string | null;
  name?: string | null;
};

type Invite = { id: string; email: string; role: UserRole; status: string };

const CAPABILITIES = Object.keys(CAPABILITY_LABELS) as Capability[];

export default function RolesClient({ userName }: { userName: string }) {
  const [licenses, setLicenses] = useState<LicenseOption[]>([]);
  const [myUserId, setMyUserId] = useState('');
  useEffect(() => {
    fetch('/api/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMyUserId(d?.user?.userId || ''))
      .catch(() => undefined);
  }, []);
  const [licenseId, setLicenseId] = useState('');
  const [matrix, setMatrix] = useState<RoleDefinition[]>(ROLE_DEFINITIONS);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('OPERATOR');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (id?: string) => {
    setLoading(true);
    setError('');
    try {
      const qs = id ? `?licenseId=${encodeURIComponent(id)}` : '';
      const res = await fetch(`/api/roles${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load roles');
      setLicenses(data.licenses || []);
      setLicenseId(data.license_id || id || '');
      setMatrix(data.matrix || ROLE_DEFINITIONS);
      setMembers(data.members || []);
      setInvites(data.invites || []);
      setCanManage(Boolean(data.can_manage));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function inviteMember(inviteRole: UserRole) {
    if (!licenseId || !email) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'invite',
          licenseId,
          email,
          name: name || undefined,
          role: inviteRole
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.hint || 'Failed to add member');
      setEmail('');
      setName('');
      setMessage(
        data.temporary_password
          ? `${displayRoleLabel(inviteRole)} added. Temporary Supabase Auth password (share once): ${data.temporary_password}`
          : `${displayRoleLabel(inviteRole)} added / invited (they already have Auth credentials).`
      );
      await load(licenseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setSaving(false);
    }
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    await inviteMember(role);
  }

  async function onAddCeo(e: FormEvent) {
    e.preventDefault();
    setRole('OPERATOR');
    await inviteMember('OPERATOR');
  }

  async function onChangeRole(membershipId: string, next: UserRole) {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_role',
          licenseId,
          membershipId,
          role: next
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      await load(licenseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  async function onSignOutEverywhere(userId: string, who: string) {
    if (
      !confirm(
        `Sign ${who} out on every device?\n\nThey will need a new phone/email code (or password) to sign in again. Their company access is unchanged.`
      )
    ) {
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/roles/revoke-sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, licenseId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not revoke sessions');
      setMessage(`Signed ${who} out everywhere (${data.revoked || 0} session(s)).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke sessions');
    } finally {
      setSaving(false);
    }
  }

  async function onRemove(membershipId: string, who: string) {
    const company = licenses.find((l) => l.id === licenseId);
    const companyName = company ? `${company.entity_name || ''} (${company.license_number || ''})` : 'this license';
    if (
      !confirm(
        `Remove ${who} from ${companyName}?\n\nThey will lose access to this company only. Their account stays active and any other companies are unaffected.`
      )
    )
      return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove', licenseId, membershipId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Remove failed');
      await load(licenseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell mode="RMO" name={userName}>
      <SettingsBack href="/dashboard/settings" />
      <div className="space-y-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl text-slate-900">Team &amp; CEOs</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              As RMO, invite or create the CEO you manage for this company. CEOs only use the CEO
              portal (/operator). ADMIN shares the RMO dashboard; PM and Foreman also use the CEO
              portal. Membership is always company-scoped.
            </p>
          </div>
          <a
            href="/dashboard/onboarding"
            className="rounded border border-slate-300 bg-white px-4 py-2 text-sm text-slate-800 hover:bg-slate-50"
          >
            Add company
          </a>
        </header>

        {error ? (
          <p className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="rounded border border-teal-300 bg-teal-50 px-3 py-2 text-sm text-teal-900">
            {message}
          </p>
        ) : null}

        <label className="block text-sm">
          <span className="text-slate-600">Company</span>
          <select
            className="mt-1 block w-full max-w-md rounded border border-slate-300 px-3 py-2"
            value={licenseId}
            onChange={(e) => {
              setLicenseId(e.target.value);
              void load(e.target.value);
            }}
          >
            {licenses.map((l) => (
              <option key={l.id} value={l.id}>
                {l.license_number} — {l.entity_name}
              </option>
            ))}
          </select>
        </label>

        <section className="space-y-3">
          <h2 className="font-serif text-xl text-slate-900">Permission matrix</h2>
          <div className="max-w-full overflow-x-auto overscroll-x-contain rounded border border-slate-200">
            <table className="min-w-[32rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="sticky left-0 bg-white py-2 pl-3 pr-4 font-medium">Capability</th>
                  {matrix.map((r) => (
                    <th key={r.role} className="px-2 py-2 font-medium">
                      {displayRoleLabel(r.role)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CAPABILITIES.map((cap) => (
                  <tr key={cap} className="border-b border-slate-100">
                    <td className="sticky left-0 bg-white py-2 pl-3 pr-4 text-slate-700">
                      {CAPABILITY_LABELS[cap]}
                    </td>
                    {matrix.map((r) => (
                      <td key={r.role} className="px-2 py-2 text-center">
                        {r.capabilities.includes(cap) ? '✓' : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
            {matrix.map((r) => (
              <li key={r.role}>
                <span className="font-medium text-slate-800">{r.label}</span> — {r.summary}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-4">
          <h2 className="font-serif text-xl text-slate-900">Company team</h2>
          {loading ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : !members.length ? (
            <p className="py-3 text-sm text-slate-500">No memberships loaded yet.</p>
          ) : (
            <>
              <ul className="space-y-3 md:hidden">
                {members.map((m) => (
                  <li key={m.id} className="border border-slate-200 bg-white p-4">
                    <p className="font-medium text-slate-900">{m.name || '—'}</p>
                    <p className="mt-0.5 break-all text-sm text-slate-600">{m.email || '—'}</p>
                    <div className="mt-3">
                      {canManage ? (
                        <label className="block text-sm">
                          <span className="text-slate-500">Role</span>
                          <select
                            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                            value={m.role}
                            disabled={saving}
                            onChange={(e) =>
                              void onChangeRole(m.id, e.target.value as UserRole)
                            }
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {displayRoleLabel(r)}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <p className="text-sm text-slate-700">{displayRoleLabel(m.role)}</p>
                      )}
                    </div>
                    {canManage ? (
                      <div className="mt-3 flex flex-wrap gap-3">
                        {m.user_id === myUserId ? (
                          <span className="text-sm text-slate-400">You</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="text-sm text-slate-700 hover:underline"
                              disabled={saving}
                              onClick={() =>
                                void onSignOutEverywhere(m.user_id, m.name || m.email || 'this person')
                              }
                            >
                              Sign out everywhere
                            </button>
                            <button
                              type="button"
                              className="text-sm text-red-700 hover:underline"
                              disabled={saving}
                              onClick={() => void onRemove(m.id, m.name || m.email || 'this person')}
                            >
                              Remove from this license
                            </button>
                          </>
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto md:block">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Name</th>
                      <th className="py-2 pr-3 font-medium">Email</th>
                      <th className="py-2 pr-3 font-medium">Role</th>
                      {canManage ? <th className="py-2 font-medium">Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3">{m.name || '—'}</td>
                        <td className="py-2 pr-3">{m.email || '—'}</td>
                        <td className="py-2 pr-3">
                          {canManage ? (
                            <select
                              className="rounded border border-slate-300 px-2 py-1"
                              value={m.role}
                              disabled={saving}
                              onChange={(e) =>
                                void onChangeRole(m.id, e.target.value as UserRole)
                              }
                            >
                              {ALL_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {displayRoleLabel(r)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            displayRoleLabel(m.role)
                          )}
                        </td>
                        {canManage ? (
                          <td className="space-x-3 py-2">
                            {m.user_id === myUserId ? (
                              <span className="text-xs text-slate-400">You</span>
                            ) : (
                              <>
                              <button
                                type="button"
                                className="text-xs text-slate-700 hover:underline"
                                disabled={saving}
                                onClick={() =>
                                  void onSignOutEverywhere(
                                    m.user_id,
                                    m.name || m.email || 'this person'
                                  )
                                }
                              >
                                Sign out everywhere
                              </button>
                              <button
                                type="button"
                                className="text-xs text-red-700 hover:underline"
                                disabled={saving}
                                onClick={() =>
                                  void onRemove(m.id, m.name || m.email || 'this person')
                                }
                              >
                                Remove from this license
                              </button>
                              </>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {invites.length ? (
            <div className="text-sm text-slate-600">
              <p className="font-medium text-slate-800">Pending invites</p>
              <ul className="mt-1 space-y-1">
                {invites.map((i) => (
                  <li key={i.id}>
                    {i.email} → {displayRoleLabel(i.role)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {canManage ? (
            <div className="space-y-6">
              <form
                onSubmit={onAddCeo}
                className="grid max-w-2xl gap-3 rounded border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
              >
                <div className="sm:col-span-2">
                  <h3 className="font-medium text-slate-900">Add CEO</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Creates or invites a company-scoped CEO (stored role OPERATOR). They sign in
                    with email/password and land on the CEO portal — not the RMO dashboard.
                  </p>
                </div>
                <label className="block text-sm">
                  CEO email
                  <input
                    type="email"
                    required
                    className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  Name (optional)
                  <input
                    className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <div className="flex items-end sm:col-span-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded bg-[#0f2a2a] px-4 py-2 text-sm font-medium text-white hover:bg-[#164040] disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Invite / create CEO'}
                  </button>
                </div>
              </form>

              <form onSubmit={onAdd} className="grid max-w-2xl gap-3 sm:grid-cols-2">
                <p className="sm:col-span-2 text-sm font-medium text-slate-800">
                  Add other roles
                </p>
                <label className="block text-sm">
                  Email
                  <input
                    type="email"
                    required
                    className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  Name (optional)
                  <input
                    className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  Role
                  <select
                    className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {displayRoleLabel(r)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Invite / add member'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Only RMO or ADMIN memberships can change the team for this company.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
