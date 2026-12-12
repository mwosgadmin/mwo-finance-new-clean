'use client';

import { useActionState, useState } from 'react';
import { FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import type { PostSettings } from '@/lib/post';
import { savePostAction, type SettingsFormState } from '../actions';

/** Offered in the currency box; any three-letter ISO 4217 code is accepted. */
const COMMON_CURRENCIES = [
  ['SGD', 'Singapore dollar'], ['MYR', 'Malaysian ringgit'], ['BND', 'Brunei dollar'], ['HKD', 'Hong Kong dollar'], ['MOP', 'Macau pataca'],
  ['TWD', 'New Taiwan dollar'], ['JPY', 'Japanese yen'], ['KRW', 'South Korean won'], ['CNY', 'Chinese yuan'], ['THB', 'Thai baht'],
  ['KHR', 'Cambodian riel'], ['VND', 'Vietnamese dong'], ['IDR', 'Indonesian rupiah'], ['AUD', 'Australian dollar'], ['NZD', 'New Zealand dollar'],
  ['AED', 'UAE dirham'], ['SAR', 'Saudi riyal'], ['QAR', 'Qatari riyal'], ['KWD', 'Kuwaiti dinar'], ['BHD', 'Bahraini dinar'],
  ['OMR', 'Omani rial'], ['JOD', 'Jordanian dinar'], ['ILS', 'Israeli shekel'], ['LBP', 'Lebanese pound'], ['EUR', 'Euro'],
  ['GBP', 'Pound sterling'], ['CHF', 'Swiss franc'], ['CAD', 'Canadian dollar'],
] as const;

export function PostForm({ settings, localEntries, timeZones, today }: { settings: PostSettings; localEntries: number; timeZones: string[]; today: string }) {
  const [state, action, pending] = useActionState<SettingsFormState, FormData>(savePostAction, undefined);
  const [currency, setCurrency] = useState(settings.localCurrency);
  const relabels = !!settings.localCurrency && currency.trim().toUpperCase() !== settings.localCurrency && localEntries > 0;
  return (
    <form action={action} className="space-y-4 rounded-lg border border-line bg-surface p-4">
      <label className="block text-xs text-ink-2">
        Post name
        <input name="postName" defaultValue={settings.postName} placeholder="e.g. MWO Singapore" required maxLength={80} className={FIELD} />
        <span className="mt-1 block text-[11px] text-muted">Shown in the menu, on the sign-in page and in the browser tab.</span>
      </label>

      <label className="block text-xs text-ink-2">
        Local currency
        <input
          name="localCurrency"
          value={currency}
          onChange={(e) => setCurrency(e.target.value.toUpperCase())}
          list="currencies"
          placeholder="e.g. SGD"
          required
          maxLength={3}
          className={`${FIELD} font-mono uppercase`}
        />
        <datalist id="currencies">
          {COMMON_CURRENCIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </datalist>
        <span className="mt-1 block text-[11px] text-muted">
          The three-letter code of the cash held besides USD. Every local-currency amount, rate (“per 1 USD”), report column
          and voucher is labelled with it.
        </span>
      </label>
      {relabels && (
        <div className="space-y-2 rounded-md border border-warn/40 bg-warn-soft/60 p-3 text-sm">
          <p>
            <span className="font-medium">{localEntries} entries already hold amounts in {settings.localCurrency}.</span> Changing the
            code relabels them as {currency || '—'}; their amounts and FX rates stay exactly as they are. Do this to correct a wrong
            code, not to start keeping cash in another currency. Reports already saved keep the currency they were made in.
          </p>
          <label className="block text-xs text-ink-2">
            Reason (kept in the history)
            <input name="reason" required maxLength={300} className={FIELD} />
          </label>
        </div>
      )}

      <label className="block text-xs text-ink-2">
        Time zone
        <select name="timeZone" defaultValue={settings.timeZone} required className={FIELD}>
          <option value="" disabled>Choose the post&rsquo;s time zone</option>
          {timeZones.map((tz) => <option key={tz} value={tz}>{tz.replace(/_/g, ' ')}</option>)}
        </select>
        <span className="mt-1 block text-[11px] text-muted">
          Decides what “today” is: the date a new entry starts with, the liquidation month it goes in, and the time on
          backups. The server runs in UTC, so without it an entry made in the morning can land on the day before.
          Today at the post: {today}.
        </span>
      </label>

      <label className="block text-xs text-ink-2">
        First year of the books
        <input name="booksOpenYear" type="number" min={2000} max={2100} defaultValue={settings.booksOpenYear ?? Number(today.slice(0, 4))} required className={`${FIELD} tabular`} />
        <span className="mt-1 block text-[11px] text-muted">
          The year the Ledger starts. ADA / ADL lines for earlier years are history; whatever was already drawn or spent
          before 1 January of this year goes in as opening balances.
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save'}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
