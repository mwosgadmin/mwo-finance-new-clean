import Link from 'next/link';
import { requireAdmin } from '@/lib/dal/session';
import { getUsers } from '@/lib/dal/users';
import { AddUserForm, UserRow } from './forms';

export default async function UsersPage() {
  const me = await requireAdmin();
  const users = await getUsers();
  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Users &amp; access</h1>
        <p className="mt-1 text-sm text-ink-2">
          Only accounts on this list can sign in. <strong className="font-medium">Admin</strong> can use everything including Settings;
          <strong className="font-medium"> Staff</strong> can use the overview, accounts, ledgers and reports;
          <strong className="font-medium"> Viewer</strong> can open every page and report but cannot add, change, approve or save anything. These roles are for the
          app only — report signatories are set on each report.
        </p>
      </header>

      <AddUserForm />

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="text-xs text-ink-2">
            <tr className="border-b border-line">
              <th className="px-4 py-2 text-left font-medium">User</th>
              <th className="px-4 py-2 text-left font-medium">Role</th>
              <th className="px-4 py-2 text-left font-medium">Access</th>
              <th className="px-4 py-2 text-right font-medium"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => <UserRow key={u.email} user={u} isSelf={u.email === me.email} />)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
