import Link from 'next/link';
import { requireAdmin } from '@/lib/dal/session';

const SECTIONS = [
  { href: '/settings/post', title: 'Post & currency', text: 'The post’s name, its local currency, its time zone and the first year of the books.' },
  { href: '/settings/users', title: 'Users & access', text: 'Who can sign in, and whether they are Admin, Staff or Viewer.' },
  { href: '/settings/accounts', title: 'Accounts & fund sources', text: 'The post’s bank accounts — add, rename or delete — and cash on hand.' },
  { href: '/settings/sub-accounts', title: 'Sub-accounts', text: 'Add, edit or delete: names, categories, usual authority and home account.' },
  { href: '/settings/authorities', title: 'ADAs & ADLs', text: 'Authorities and their lines by sub-account and year.' },
  { href: '/settings/categories', title: 'Categories & programs', text: 'UACS object codes, the AKSYON Fund columns and WFP programs.' },
  { href: '/settings/payors', title: 'Payors', text: 'Staff who may pay an office expense personally and be paid back.' },
  { href: '/settings/local-hires', title: 'Local hires', text: 'The payslip sheet: who is paid from Local Hire, and what each is due a month.' },
  { href: '/settings/months', title: 'Lock liquidation months', text: 'Close off a month that has been reported, so nothing new lands in it.' },
  { href: '/settings/backup', title: 'Save data', text: 'Download a backup of the books.' },
  { href: '/settings/year', title: 'Close year', text: 'Lock a year so nothing dated in it can change — after a backup.' },
];

export default async function SettingsPage() {
  await requireAdmin();
  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="text-sm text-muted">Admin only · every change here is kept in the history with who made it</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        {SECTIONS.map((s) => (
          <Link key={s.title} href={s.href} className="block rounded-lg border border-line bg-surface p-4 hover:border-axis hover:shadow-sm">
            <div className="text-sm font-medium">{s.title}</div>
            <p className="mt-1 text-xs text-ink-2">{s.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
