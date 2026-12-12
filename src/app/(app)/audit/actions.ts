'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUDIT_YEAR_COOKIE } from '@/lib/dal/audit';
import { requireAuditView } from '@/lib/dal/session';

/** Only ever back into the Audit view: the path arrives in the form, so it is not to be trusted as a redirect. */
const safePath = (raw: unknown): string => {
  const value = typeof raw === 'string' ? raw : '';
  return /^\/audit(\/[A-Za-z0-9._~%-]{1,64})?$/.test(value) ? value : '/audit';
};

/**
 * Stores the chosen year for the rest of the session and returns to the tab the user was on, so the year follows
 * them between sub-accounts until they change it (Labor Attaché, 27 Nov 2026).
 */
export async function chooseAuditYear(formData: FormData): Promise<void> {
  await requireAuditView();
  const path = safePath(formData.get('path'));
  const year = String(formData.get('year') ?? '');
  if (!/^\d{4}$/.test(year)) redirect(path);
  // no maxAge: a session cookie, gone when the browser closes
  (await cookies()).set(AUDIT_YEAR_COOKIE, year, { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect(`${path}?year=${year}`);
}
