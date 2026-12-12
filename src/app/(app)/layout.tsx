import Image from 'next/image';
import { Suspense } from 'react';
import { NavLinks } from '@/components/NavLinks';
import { getAuditBooks } from '@/lib/dal/books';
import { getPostSettings } from '@/lib/dal/post';
import { ROLE_LABEL, requireUser } from '@/lib/dal/session';
import { fundCategory, trackerFunds } from '@/lib/engine';
import { postTitle } from '@/lib/post';
import { signOutAction } from './actions';
// imported rather than linked from /public: static imports are served from _next/static, which the sign-in proxy lets through
import logo from '../../../public/logo.png';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Pages check again through the data-access layer; a layout does not re-run on every navigation.
  const user = await requireUser();
  const [books, post] = await Promise.all([getAuditBooks(), getPostSettings()]);
  // Admins see how many drafts wait for approval beside Ledgers
  const draftCount = user.role === 'ADMIN' ? books.entries.filter((e) => e.status === 'DRAFT').length : 0;
  // one tracker per active sub-account, in the order Settings lists them
  const subAccounts = trackerFunds(books).map((c) => ({ href: c.path, label: c.title, category: fundCategory(books.funds.find((f) => f.id === c.fund)) }));
  return (
    // phones: a bar across the top; md and up: the sidebar
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="relative flex shrink-0 flex-col gap-3 border-b border-line bg-surface px-4 py-3 md:w-60 md:gap-0 md:border-r md:border-b-0 md:px-3 md:py-5 print:hidden">
        <div aria-hidden className="brand-strip absolute inset-x-0 top-0 h-1" />
        <div className="flex items-center justify-between gap-3 md:mb-6 md:block md:px-2">
          <div className="flex items-center gap-2.5">
            <Image src={logo} alt="" width={32} height={32} className="shrink-0" />
            <div>
              <div className="text-sm font-semibold leading-tight">{postTitle(post)}</div>
              <div className="text-xs text-muted">Finance</div>
            </div>
          </div>
          <form action={signOutAction} className="text-xs md:hidden">
            <button type="submit" className="text-ink-2 underline hover:text-ink">Sign out</button>
          </form>
        </div>
        {/* NavLinks reads the query string to remember each page's filters, which needs a Suspense boundary */}
        <Suspense fallback={null}>
          <NavLinks isAdmin={user.role === 'ADMIN'} isAuditor={user.role === 'AUDITOR'} draftCount={draftCount} subAccounts={subAccounts} />
        </Suspense>
        <div className="mt-auto hidden border-t border-line px-2 pt-4 text-xs md:block">
          <div className="truncate font-medium">{user.name}</div>
          <div className="text-muted">{ROLE_LABEL[user.role]}</div>
          <form action={signOutAction}>
            <button type="submit" className="mt-2 text-ink-2 underline hover:text-ink">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 print:p-0">{children}</main>
    </div>
  );
}
