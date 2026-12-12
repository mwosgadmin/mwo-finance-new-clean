import { roundHalfUp, localToUsd, sumCents, type Cents } from './money';
import { isPayment } from './ledger';
import type { ReportData, ReportKind } from './reports';
import type { Books } from './types';

export interface SummaryLine {
  key: string; // uacs id ('' = no code)
  code: string; // UACS object code, or AF-0x for AKSYON Fund
  name: string;
  local: Cents;
  usd: Cents;
  usdEquivalent: Cents;
  php: Cents;
  /** 'not-on-form' = coded outside this form's set (needs recoding); 'uncoded' = no code at all */
  flag: null | 'not-on-form' | 'uncoded';
}

export interface SummaryOfCashDisbursements {
  fund: string;
  month: string;
  kind: ReportKind;
  rates: { localPerUsd: number; phpPerUsd: number };
  lines: SummaryLine[];
  totals: { local: Cents; usd: Cents; usdEquivalent: Cents; php: Cents };
}

const isAfCode = (id: string) => /^AF-\d\d$/.test(id);

/**
 * Summary of Cash Disbursements (the summary of expenses, §8.3): the month's payments by line —
 * MOOE and every other sub-account by UACS object code only; AKSYON Fund by AF column only.
 * Converted at the single local and PHP rates printed on the form. Payments coded outside the form's set, or not
 * coded, are shown and counted so the totals still tie to the CDReg.
 */
export function summaryOfCashDisbursements(
  books: Books,
  data: ReportData,
  rates: { localPerUsd: number; phpPerUsd: number },
): SummaryOfCashDisbursements {
  const af = data.kind === 'AF';
  const byKey = new Map<string, { local: Cents; usd: Cents }>();
  const add = (key: string, local: Cents, usd: Cents) => {
    const t = byKey.get(key) ?? { local: 0, usd: 0 };
    t.local += local;
    t.usd += usd;
    byKey.set(key, t);
  };
  for (const l of data.cash) if (isPayment(l.type)) add(l.uacsId, l.outLocal, l.outUsd);
  for (const l of data.direct) if (isPayment(l.type)) add(l.uacsId, 0, l.outUsd);

  const line = (key: string, code: string, name: string, flag: SummaryLine['flag']): SummaryLine => {
    const t = byKey.get(key) ?? { local: 0, usd: 0 };
    const usdEquivalent = localToUsd(t.local, rates.localPerUsd) + t.usd;
    return { key, code, name, local: t.local, usd: t.usd, usdEquivalent, php: roundHalfUp(usdEquivalent * rates.phpPerUsd), flag };
  };

  const form = books.uacs.filter((u) => u.active && (af ? isAfCode(u.id) : !isAfCode(u.id)));
  const lines = form.map((u) => line(u.id, af ? u.id : u.code, u.name, null));
  const uacs = new Map(books.uacs.map((u) => [u.id, u]));
  for (const key of byKey.keys()) {
    if (!key) { lines.push(line('', '', af ? 'No AF column' : 'No UACS code', 'uncoded')); continue; }
    if (form.some((u) => u.id === key)) continue;
    const u = uacs.get(key);
    lines.push(line(key, u?.code ?? key, `${u?.name ?? key} — not ${af ? 'an AF column' : 'a UACS code'} for this fund; recode it`, 'not-on-form'));
  }
  return {
    fund: data.fund, month: data.month, kind: data.kind, rates, lines,
    totals: {
      local: sumCents(lines.map((l) => l.local)),
      usd: sumCents(lines.map((l) => l.usd)),
      usdEquivalent: sumCents(lines.map((l) => l.usdEquivalent)),
      php: sumCents(lines.map((l) => l.php)),
    },
  };
}
