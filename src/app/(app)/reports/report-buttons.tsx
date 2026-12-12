'use client';

import { useActionState } from 'react';
import { BUTTON, FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import { REPORT_NAME_KEYS, REPORT_NAME_LABEL, type ReportNames } from '@/lib/reportNames';
import { saveNamesAction, saveReportAction, submitReportAction } from './actions';

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className={BUTTON}>Print / save as PDF</button>;
}

/** Saves the previewed report with the same choices it was generated from. */
export function SaveReportButton({ request }: { request: Record<string, string> }) {
  const [state, action, pending] = useActionState(saveReportAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      {Object.entries(request).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save report'}</button>
      <FormMessage state={state} />
    </form>
  );
}

export function SubmitReportButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(submitReportAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={BUTTON}>{pending ? 'Marking…' : 'Mark as submitted'}</button>
      <FormMessage state={state} />
    </form>
  );
}

export function ReportNamesForm({ names }: { names: ReportNames }) {
  const [state, action, pending] = useActionState(saveNamesAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
        {REPORT_NAME_KEYS.map((k) => (
          <div key={k}>
            <label htmlFor={k} className="block text-xs text-ink-2">{REPORT_NAME_LABEL[k].label}</label>
            <input id={k} name={k} defaultValue={names[k]} maxLength={120} className={FIELD} />
            <p className="mt-1 text-[11px] text-muted">Printed on: {REPORT_NAME_LABEL[k].where}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save names'}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
