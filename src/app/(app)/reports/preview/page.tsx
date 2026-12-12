import Link from 'next/link';
import { PRIMARY } from '@/components/form-message';
import { FIELD, firstParam, type SearchParams } from '@/components/ledger';
import { ReportChecks } from '@/components/reports/checks';
import { ReportDocument } from '@/components/reports/document';
import { REPORT_TYPE_LABEL, reportKind } from '@/lib/engine';
import { getBooks } from '@/lib/dal/books';
import { getReportNames, previewReport, ReportError } from '@/lib/dal/reports';
import { preparers } from '@/lib/reportNames';
import { canChange, requireUser } from '@/lib/dal/session';
import { PrintButton, SaveReportButton } from '../report-buttons';

/** Asked first: the report is then built with this name as Prepared by. */
async function ChoosePreparer({ raw }: { raw: Record<string, string> }) {
  const [names, books] = await Promise.all([getReportNames(), getBooks()]);
  const people = preparers(names, reportKind(books, raw.fund || '') === 'AF' ? 'AF' : 'MOOE');
  return (
    <div className="max-w-lg space-y-4">
      <Link href="/reports" className="text-xs text-ink-2 hover:underline">← Reports</Link>
      <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
        <div>
          <h1 className="text-lg font-semibold">Who prepared this report?</h1>
          <p className="text-sm text-muted">The name prints under PREPARED BY. You can pick a different one next time.</p>
        </div>
        {!people.length && (
          <p className="text-sm text-ink-2">
            The names printed on reports are not set yet — add them under{' '}
            <Link href="/reports/names" className="underline hover:text-ink">Reports → Names</Link>.
          </p>
        )}
        <form method="get" className="space-y-3">
          {Object.entries(raw).filter(([k, v]) => k !== 'by' && v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <label htmlFor="by" className="block text-xs text-ink-2">
            Prepared by
            <select id="by" name="by" defaultValue={people[0]?.id ?? 'none'} className={FIELD}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.designation ? `${p.name} — ${p.designation}` : p.name}</option>)}
              {/* a new post has no names yet: the report can still be made, with Prepared by left blank */}
              {!people.length && <option value="none">No names yet — leave blank</option>}
            </select>
          </label>
          <button type="submit" className={PRIMARY}>Make the report</button>
        </form>
      </div>
    </div>
  );
}

export default async function ReportPreviewPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const raw = Object.fromEntries(['type', 'fund', 'month', 'local', 'php', 'by'].map((k) => [k, firstParam(sp[k])]));

  // who prepared it is asked before the report is made (Labor Attaché, 16 Sep 2026)
  if (!raw.by) return <ChoosePreparer raw={raw} />;
  let preview: Awaited<ReturnType<typeof previewReport>>;
  try {
    preview = await previewReport(raw);
  } catch (e) {
    if (!(e instanceof ReportError)) throw e;
    return (
      <div className="max-w-3xl space-y-3">
        <Link href="/reports" className="text-xs text-ink-2 hover:underline">← Reports</Link>
        <p role="alert" className="flex gap-1.5 text-sm"><span aria-hidden className="text-critical">⚠</span>{e.message}</p>
      </div>
    );
  }
  const { snapshot, checks, names } = preview;
  const canSave = canChange(await requireUser());

  return (
    <div className="space-y-4">
      <div className="max-w-6xl space-y-3 print:hidden">
        <Link href="/reports" className="text-xs text-ink-2 hover:underline">← Reports</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{REPORT_TYPE_LABEL[snapshot.type]}</h1>
            <p className="text-sm text-muted">Preview from the books as they are now — not saved yet.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PrintButton />
            {/* a Viewer can read and print a report, not save a copy */}
            {canSave && <SaveReportButton request={raw} />}
          </div>
        </div>
        <ReportChecks checks={checks} />
      </div>
      <ReportDocument report={snapshot} names={names} />
    </div>
  );
}
