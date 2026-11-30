import { resolveNotificationEmail } from './alertRecipients';

/**
 * Pure helpers for resolving which operators (CEOs) get reminder email and
 * at which address. No Supabase / Next imports so it stays unit-testable.
 */

export type OperatorMemberRow = {
  user_id: string;
  role: string;
  users:
    | { id?: string; user_name?: string; user_email?: string }
    | Array<{ id?: string; user_name?: string; user_email?: string }>
    | null;
};

/**
 * Turn license memberships into the operators who get reminders.
 * Skips RMO/ADMIN supervisors and collapses multiple user rows that resolve to
 * the same notification mailbox (see resolveNotificationEmail).
 */
export function collapseOperatorMembers(members: OperatorMemberRow[]): {
  operators: Array<{ id: string; name: string; email: string }>;
  aliasIdsByOperator: Map<string, Set<string>>;
} {
  // The RMO/admin supervises; they are never required to file reports, even if
  // they also hold an OPERATOR row on the license.
  const supervisorIds = new Set(
    members
      .filter((m) => m.role === 'RMO' || m.role === 'ADMIN')
      .map((m) => m.user_id as string)
  );

  // One person can hold several user rows (e.g. Eric: gmail login + work login).
  // Collapse rows whose notification address resolves to the same mailbox so
  // they get one reminder at the resolved (work) address, and reports filed
  // from either login count for that person.
  const operatorsMap = new Map<string, { id: string; name: string; email: string }>();
  const aliasIdsByOperator = new Map<string, Set<string>>();
  const operatorIdByContact = new Map<string, string>();
  for (const row of members) {
    const u = (Array.isArray(row.users) ? row.users[0] : row.users) as {
      id?: string;
      user_name?: string;
      user_email?: string;
    } | null;
    if (!u?.id || operatorsMap.has(u.id) || supervisorIds.has(u.id)) continue;
    if (row.role === 'RMO' || row.role === 'ADMIN') continue;
    const rawEmail = (u.user_email || '').trim();
    const contact = resolveNotificationEmail(rawEmail);
    const existingId = contact ? operatorIdByContact.get(contact) : undefined;
    if (existingId) {
      aliasIdsByOperator.get(existingId)?.add(u.id);
      // Prefer the row whose own email IS the resolved address as primary id.
      if (rawEmail.toLowerCase() === contact && existingId !== u.id) {
        const prev = operatorsMap.get(existingId)!;
        const aliases = aliasIdsByOperator.get(existingId)!;
        operatorsMap.delete(existingId);
        aliasIdsByOperator.delete(existingId);
        operatorsMap.set(u.id, { ...prev, id: u.id, email: contact });
        aliasIdsByOperator.set(u.id, aliases);
        operatorIdByContact.set(contact, u.id);
      }
      continue;
    }
    operatorsMap.set(u.id, {
      id: u.id,
      name: (u.user_name || u.user_email || 'Operator').trim(),
      email: contact || rawEmail
    });
    aliasIdsByOperator.set(u.id, new Set([u.id]));
    if (contact) operatorIdByContact.set(contact, u.id);
  }
  return { operators: Array.from(operatorsMap.values()), aliasIdsByOperator };
}
