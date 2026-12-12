import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { findActiveUser } from '@/lib/db/users';
import { getDb } from '@/lib/db/client';

/**
 * Admin approves and edits; Staff enters drafts; Viewer only reads pages and reports (17 Sep 2026); Auditor sees
 * only the Audit view — figures with no signatories, no edit affordances and none of the filed COA documents
 * (25 Nov 2026).
 */
export type Role = 'ADMIN' | 'STAFF' | 'VIEWER' | 'AUDITOR';

/** One place to name a role, so adding one cannot leave a page spelling out three of the four. */
export const ROLE_LABEL: Readonly<Record<Role, string>> = { ADMIN: 'Admin', STAFF: 'Staff', VIEWER: 'Viewer', AUDITOR: 'Auditor' };

export interface CurrentUser {
  email: string;
  name: string;
  role: Role;
}

/** The signed-in user, re-checked against the approved list on every request. Null when not signed in or not approved. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;
  const user = await findActiveUser(await getDb(), email);
  if (!user) return null;
  return { email: user.email, name: user.name || session.user?.name || user.email, role: user.role };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

/** Whether this user may add or change anything: Admin and Staff only. */
export const canChange = (user: Pick<CurrentUser, 'role'>) => user.role === 'ADMIN' || user.role === 'STAFF';

/** The Audit view is all an Auditor may open. */
export const AUDIT_HOME = '/audit';
export const isAuditor = (user: Pick<CurrentUser, 'role'>) => user.role === 'AUDITOR';

/**
 * Guards every page outside the Audit view. A layout cannot do this — it does not re-run on each navigation — so
 * each page calls it, the same way the Admin pages call `requireAdmin`.
 */
export async function requireNonAuditor(): Promise<CurrentUser> {
  const user = await requireUser();
  if (isAuditor(user)) redirect(AUDIT_HOME);
  return user;
}

/** The Audit view itself: open to an Auditor, and to an Admin checking what the Auditor sees. */
export async function requireAuditView(): Promise<CurrentUser> {
  return requireUser();
}

/** Anyone who may add or change data. A Viewer is sent back to the overview — checked on the server for every write. */
export async function requireEditor(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canChange(user)) redirect(isAuditor(user) ? AUDIT_HOME : '/');
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== 'ADMIN') redirect(isAuditor(user) ? AUDIT_HOME : '/');
  return user;
}
