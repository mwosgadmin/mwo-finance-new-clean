import 'server-only';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import { APP_ROLES, countOtherActiveAdmins, findUser, listUsers, updateUser, upsertUser, type AppRole, type AppUser } from '@/lib/db/users';
import { requireAdmin } from './session';

const Role = z.enum(APP_ROLES);
const NewUser = z.object({
  name: z.string().trim().min(1, 'Enter the name.').max(120),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.')),
  role: Role,
});

export class UserError extends Error {}

/** Admins only. */
export async function getUsers(): Promise<AppUser[]> {
  await requireAdmin();
  return listUsers(await getDb());
}

/** Admins only. Adds a user to the approved list (or reactivates one who was removed). */
export async function addUser(input: { name: unknown; email: unknown; role: unknown }): Promise<AppUser> {
  await requireAdmin();
  const parsed = NewUser.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message ?? 'Check the details.');
  const db = await getDb();
  const existing = await findUser(db, parsed.data.email);
  if (existing?.active) throw new UserError(`${parsed.data.email} is already on the list.`);
  await upsertUser(db, parsed.data);
  return { ...parsed.data, active: true };
}

/** Admins only. Changes a user's role or access; the last active Admin can never be removed or demoted. */
export async function changeAccess(emailInput: unknown, change: { role?: unknown; active?: unknown }): Promise<void> {
  const admin = await requireAdmin();
  const email = z.string().trim().toLowerCase().pipe(z.email()).parse(emailInput);
  const role = change.role === undefined ? undefined : Role.parse(change.role) as AppRole;
  const active = change.active === undefined ? undefined : z.boolean().parse(change.active);
  const db = await getDb();
  const user = await findUser(db, email);
  if (!user) throw new UserError('That user is not on the list.');
  const losesAdmin = user.role === 'ADMIN' && user.active && ((role !== undefined && role !== 'ADMIN') || active === false);
  if (losesAdmin && email === admin.email) throw new UserError('You cannot remove your own Admin access. Ask another Admin.');
  if (losesAdmin && (await countOtherActiveAdmins(db, email)) === 0) throw new UserError('There must always be at least one active Admin.');
  await updateUser(db, email, { ...(role ? { role } : {}), ...(active === undefined ? {} : { active }) });
}
