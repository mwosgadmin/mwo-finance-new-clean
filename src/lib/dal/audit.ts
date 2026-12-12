import 'server-only';
import { cookies } from 'next/headers';

/** The first calendar year the ledger holds; earlier years exist only once that history is loaded. */
export const FIRST_AUDIT_YEAR = 2026;

/** Session cookie, deliberately with no maxAge: the year lasts as long as the browser session and no longer. */
export const AUDIT_YEAR_COOKIE = 'audit-year';

const clean = (value: string | undefined | null): string | null =>
  value && /^\d{4}$/.test(value) && Number(value) >= 2000 && Number(value) <= 2100 ? value : null;

/**
 * Which year the Audit view is showing (Labor Attaché, 27 Nov 2026): the one in the link if the link carries one,
 * else the one picked earlier in this session, else this calendar year — or the first the ledger holds, whichever
 * is later. Picking a year stores it, so moving between sub-account tabs keeps it until the user changes it.
 */
export async function auditYear(param?: string | string[]): Promise<string> {
  const fromLink = clean(Array.isArray(param) ? param[0] : param);
  if (fromLink) return fromLink;
  const fromSession = clean((await cookies()).get(AUDIT_YEAR_COOKIE)?.value);
  if (fromSession) return fromSession;
  return String(Math.max(FIRST_AUDIT_YEAR, new Date().getUTCFullYear()));
}
