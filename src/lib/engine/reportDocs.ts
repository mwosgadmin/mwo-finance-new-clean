import { bankRecMatrix, type BankRecMatrix } from './bankRec';
import { bankAccounts, bankKind } from './ledger';
import { cashDisbursementsRegister, type CashDisbursementsRegister } from './register';
import { reportData, reportKind, type ReportData } from './reports';
import { summaryOfCashDisbursements, type SummaryOfCashDisbursements } from './summary';
import { BANK_KIND_LABEL, type Books } from './types';

/**
 * The reports the app generates (§8, §9). The bank reconciliation is the office's running grid for one bank account;
 * the COA single-month VF reconciliation waits for the actual collections source.
 */
export type ReportType = 'CDREC' | 'CDREG' | 'SUMMARY' | 'BANKREC';

export const REPORT_TYPES: readonly ReportType[] = ['CDREC', 'CDREG', 'SUMMARY', 'BANKREC'];

export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  CDREC: 'Cash Disbursements Record (CDRec)',
  CDREG: 'Cash Disbursements Register (CDReg)',
  SUMMARY: 'Summary of Cash Disbursements',
  BANKREC: 'Bank reconciliation',
};

export interface ReportRequest {
  type: ReportType;
  /** sub-account; for the bank reconciliation, the bank account (blank: the first Regular Fund account) */
  fund: string;
  /** liquidation month (for the bank reconciliation: 1 January to the end of this month) */
  month: string;
  /** Summary only: local currency per USD and PHP per USD printed on the form */
  localPerUsd?: number;
  phpPerUsd?: number;
}

/**
 * `currency` is the local currency's code as it was when the report was made, so a saved copy keeps printing it
 * even if the post's setting changes later.
 */
type SnapshotBase = { fund: string; fundName: string; month: string; currency: string };
export type ReportSnapshot =
  | (SnapshotBase & { type: 'CDREC'; data: ReportData })
  | (SnapshotBase & { type: 'CDREG'; register: CashDisbursementsRegister })
  | (SnapshotBase & { type: 'SUMMARY'; summary: SummaryOfCashDisbursements })
  | (SnapshotBase & { type: 'BANKREC'; bank: { name: string; accountNo: string; kind: string }; matrix: BankRecMatrix });

/** The local currency a report was made in, as it is printed. */
export const snapshotCurrency = (r: { currency?: string }): string => r.currency || 'Local';

export class ReportRequestError extends Error {}

/** A CDReg exists only for the MOOE and AKSYON Fund sub-accounts; everything else reports on a CDRec (§8). */
export function reportTypesFor(books: Pick<Books, 'funds'>, fund: string): ReportType[] {
  return reportKind(books, fund) === 'OTHER' ? ['CDREC', 'SUMMARY'] : ['CDREC', 'CDREG', 'SUMMARY'];
}

/** Liquidation months that have entries, newest first. */
export function reportMonths(books: Books): string[] {
  return [...new Set(books.entries.filter((e) => e.status === 'POSTED' && e.type !== 'OPENING_BALANCE').map((e) => e.month))].sort().reverse();
}

/** Builds one report as plain data, ready to show or to keep as the saved copy. */
export function buildReport(books: Books, req: ReportRequest): ReportSnapshot {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(req.month)) throw new ReportRequestError('Choose the month.');
  const currency = books.localCurrency;
  if (req.type === 'BANKREC') {
    // a sub-account picked by mistake falls back to the first Regular Fund account rather than failing
    const id = bankKind(books, req.fund) ? req.fund : bankAccounts(books, 'REGULAR')[0] || bankAccounts(books)[0] || '';
    const account = books.accounts.find((a) => a.id === id);
    if (!account || !bankKind(books, id)) throw new ReportRequestError('Choose the bank account.');
    const kind = BANK_KIND_LABEL[bankKind(books, id)!];
    return {
      type: 'BANKREC', fund: id, fundName: `${account.name} · ${kind}`, month: req.month, currency,
      bank: { name: account.name, accountNo: account.accountNo, kind }, matrix: bankRecMatrix(books, id, req.month),
    };
  }
  const fund = books.funds.find((f) => f.id === req.fund);
  if (!fund) throw new ReportRequestError('Choose the sub-account.');
  if (!reportTypesFor(books, fund.id).includes(req.type)) {
    throw new ReportRequestError(`${fund.name} reports on a CDRec only — there is no CDReg for it (rulebook §8).`);
  }
  const data = reportData(books, fund.id, req.month);
  const base = { fund: fund.id, fundName: fund.name, month: req.month, currency };
  if (req.type === 'CDREC') return { type: 'CDREC', ...base, data };
  if (req.type === 'CDREG') return { type: 'CDREG', ...base, register: cashDisbursementsRegister(data) };
  const localPerUsd = req.localPerUsd ?? 0;
  const phpPerUsd = req.phpPerUsd ?? 0;
  if (!(localPerUsd > 0) || !(phpPerUsd > 0)) throw new ReportRequestError(`Enter the ${currency} and PHP rates printed on the Summary.`);
  return { type: 'SUMMARY', ...base, summary: summaryOfCashDisbursements(books, data, { localPerUsd, phpPerUsd }) };
}

export interface ReportCheck {
  label: string;
  ok: boolean;
  detail?: string;
}

/** What to look at before saving or submitting: the report's own math checks (§8, §9). */
export function reportChecks(r: ReportSnapshot): ReportCheck[] {
  if (r.type === 'CDREC') {
    const d = r.data;
    return [
      { label: 'Start + money in − money out ± FX rounding = end', ok: Math.abs(d.difference) <= 1, detail: `difference ${(d.difference / 100).toFixed(2)}` },
      { label: 'Has something to report', ok: d.cash.length + d.direct.length + d.lots.length + d.banks.length > 0 },
    ];
  }
  if (r.type === 'CDREG') {
    return (['local', 'usd'] as const).map((k) => ({
      label: `${k === 'local' ? snapshotCurrency(r) : 'USD'} section: breakdown columns + OTHERS = total payments`,
      ok: r.register[k].ok,
    }));
  }
  if (r.type === 'SUMMARY') {
    const flagged = r.summary.lines.filter((l) => l.flag && (l.local || l.usd));
    return [{
      label: 'Every payment is coded for this form',
      ok: flagged.length === 0,
      detail: flagged.length ? flagged.map((l) => l.name).join('; ') : undefined,
    }];
  }
  const off = r.matrix.months.filter((_, i) => r.matrix.difference[i] !== null && r.matrix.difference[i] !== 0);
  const missing = r.matrix.months.filter((_, i) => r.matrix.bank[i] === null);
  return [
    { label: 'Book ending = statement balance every month', ok: off.length === 0, detail: off.length ? `off in ${off.join(', ')}` : undefined },
    { label: 'A statement balance for every month', ok: missing.length === 0, detail: missing.length ? `none for ${missing.join(', ')}` : undefined },
  ];
}
