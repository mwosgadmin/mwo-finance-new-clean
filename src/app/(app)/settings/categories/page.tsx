import Link from 'next/link';
import { getCategories } from '@/lib/dal/settings';
import { AddProgramForm, AddUacsForm, ProgramRowForm, UacsRowForm } from './forms';

export default async function CategoriesSettingsPage() {
  const { uacs, programs } = await getCategories();
  const isAf = (id: string) => /^AF-\d\d$/.test(id);
  const mooe = uacs.filter((u) => !isAf(u.id));
  const af = uacs.filter((u) => isAf(u.id));
  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Categories &amp; programs</h1>
        <p className="mt-1 text-sm text-ink-2">
          What an expense is coded to. MOOE and the other sub-accounts use the <strong className="font-medium">UACS object codes</strong>;
          the ten marked “CDReg column” have their own column on the LR-MOOE-CDReg, every other code goes under OTHERS.
          AKSYON Fund payments use the AF columns, which follow from the classification picked on the sub-account&rsquo;s page.
          A category or program can be deleted only while no entry uses it — retire it by unticking “Active”.
        </p>
      </header>

      <section aria-labelledby="uacs" className="space-y-2">
        <h2 id="uacs" className="text-base font-semibold">UACS categories</h2>
        <AddUacsForm />
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line text-left">
                <th className="w-24 px-3 py-2 font-medium">Id</th>
                <th className="px-3 py-2 font-medium">UACS object code · name</th>
                <th className="w-24 px-3 py-2" />
              </tr>
            </thead>
            <tbody>{mooe.map((u) => <UacsRowForm key={u.id} row={u} />)}</tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="af" className="space-y-2">
        <h2 id="af" className="text-base font-semibold">AKSYON Fund columns</h2>
        <p className="text-xs text-muted">Fixed by the AF report templates (rulebook §8.2); only their names can be edited.</p>
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <tbody>{af.map((u) => <UacsRowForm key={u.id} row={u} fixed />)}</tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="programs" className="space-y-2">
        <h2 id="programs" className="text-base font-semibold">WFP programs</h2>
        <p className="text-xs text-muted">MOOE and the other sub-accounts group their spending by WFP program on their pages.</p>
        <AddProgramForm />
        {programs.length ? (
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-sm">
              <tbody>{programs.map((p) => <ProgramRowForm key={p.id} row={p} />)}</tbody>
            </table>
          </div>
        ) : <p className="text-sm text-ink-2">No programs yet.</p>}
      </section>
    </div>
  );
}
