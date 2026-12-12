/** The approved list: who may sign in, and their app role (Admin / Staff / Viewer / Auditor — not the report signatories). */
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import type { Db } from './client';
import { appUsers } from './schema';

export const APP_ROLES = ['ADMIN', 'STAFF', 'VIEWER', 'AUDITOR'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export interface AppUser {
  email: string;
  name: string;
  role: AppRole;
  active: boolean;
}

const normalize = (email: string) => email.trim().toLowerCase();

/**
 * `role` is a plain text column, so a value the app does not know could be anything. Read it against the list and
 * fall back to the LEAST privileged role, never to STAFF: falling back to STAFF would hand write access to a role
 * that was added to the database before the app understood it (25 Nov 2026).
 */
const toRole = (value: string): AppRole => ((APP_ROLES as readonly string[]).includes(value) ? (value as AppRole) : 'VIEWER');
const toUser = (r: typeof appUsers.$inferSelect): AppUser => ({ email: r.email, name: r.name, role: toRole(r.role), active: r.active });

export async function findActiveUser(db: Db, email: string): Promise<AppUser | null> {
  const rows = await db.select().from(appUsers).where(eq(appUsers.email, normalize(email))).limit(1);
  return rows[0]?.active ? toUser(rows[0]) : null;
}

export async function findUser(db: Db, email: string): Promise<AppUser | null> {
  const rows = await db.select().from(appUsers).where(eq(appUsers.email, normalize(email))).limit(1);
  return rows[0] ? toUser(rows[0]) : null;
}

export async function listUsers(db: Db): Promise<AppUser[]> {
  return (await db.select().from(appUsers).orderBy(asc(appUsers.name), asc(appUsers.email))).map(toUser);
}

/** Adds the user, or reactivates and updates them if already on the list. */
export async function upsertUser(db: Db, user: { email: string; name?: string; role: AppRole }): Promise<void> {
  const email = normalize(user.email);
  await db.insert(appUsers)
    .values({ email, name: user.name ?? '', role: user.role, active: true })
    .onConflictDoUpdate({ target: appUsers.email, set: { role: user.role, active: true, ...(user.name ? { name: user.name } : {}) } });
}

export async function updateUser(db: Db, email: string, change: { role?: AppRole; active?: boolean; name?: string }): Promise<void> {
  await db.update(appUsers).set(change).where(eq(appUsers.email, normalize(email)));
}

/**
 * The first Admin of a new post (AUTH_BOOTSTRAP_ADMIN): added when that email signs in while the books have no
 * active Admin at all. While any Admin is active it does nothing; if every Admin has been deactivated it lets that
 * one email back in, which only whoever controls the deployment's settings can arrange. Returns the user it added.
 */
export async function bootstrapAdmin(db: Db, email: string, bootstrap: string | undefined, name = ''): Promise<AppUser | null> {
  if (!bootstrap || normalize(email) !== normalize(bootstrap)) return null;
  if (await countOtherActiveAdmins(db, '')) return null;
  await upsertUser(db, { email, name, role: 'ADMIN' });
  return findActiveUser(db, email);
}

/** Active Admins other than `email` — used so the last Admin cannot be removed. */
export async function countOtherActiveAdmins(db: Db, email: string): Promise<number> {
  const rows = await db.select({ n: sql<number>`count(*)` }).from(appUsers)
    .where(and(eq(appUsers.role, 'ADMIN'), eq(appUsers.active, true), ne(appUsers.email, normalize(email))));
  return Number(rows[0].n);
}
