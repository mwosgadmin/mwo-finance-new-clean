import 'server-only';
import { cache } from 'react';
import { buildOverview, type Books, type Overview } from '@/lib/engine';
import { loadBooksCached } from '@/lib/db/books';
import { getDb } from '@/lib/db/client';
import { requireNonAuditor, requireUser } from './session';

/** Asked for once per request, whichever guard asked; held in memory between requests until something changes. */
const booksForRequest = cache(async (): Promise<Books> => loadBooksCached(await getDb()));

/** The overview is worked out once for each copy of the books, not once per page load. */
const overviews = new WeakMap<Books, Overview>();
function overviewOf(books: Books): Overview {
  let o = overviews.get(books);
  if (!o) { o = buildOverview(books); overviews.set(books, o); }
  return o;
}

/**
 * The books behind the working app, for signed-in, approved users. An Auditor is sent to the Audit view instead:
 * every page that reads this one carries edit affordances or a filed COA document, which the Audit view excludes.
 * This is the chokepoint — guarding here covers the pages that rely on the data-access layer rather than their own
 * check (25 Nov 2026).
 */
export const getBooks = cache(async (): Promise<Books> => {
  await requireNonAuditor();
  return booksForRequest();
});

/** The books behind the Audit view: figures only, open to every signed-in role including an Auditor. */
export const getAuditBooks = cache(async (): Promise<Books> => {
  await requireUser();
  return booksForRequest();
});

export const getOverview = cache(async (): Promise<Overview> => overviewOf(await getBooks()));
export const getAuditOverview = cache(async (): Promise<Overview> => overviewOf(await getAuditBooks()));
