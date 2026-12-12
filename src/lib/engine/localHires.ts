import { formatCents, toCents, type Cents } from './money';

/** One local hire and what they are due each month, in local-currency cents. */
export interface LocalHire {
  name: string;
  fund: string;
  active: boolean;
  housing: Cents;
  medical: Cents;
  basic: Cents;
  /** yyyy-mm, the last month they are due a fee (the month they left); '' when still here or not known */
  left: string;
}

export const monthlyFee = (h: LocalHire): Cents => h.housing + h.medical + h.basic;

export interface LocalHireRow extends LocalHire {
  monthly: Cents;
  /** months counted for this person: January to the month chosen, or to the month they left if that came first */
  months: number;
  /** what the year to date should have cost at this monthly amount */
  expectedYtd: Cents;
  /** actually disbursed to them in the period, local currency: payments whose payee is this person */
  paid: Cents;
  /** disbursed to them in USD, which the local-currency balance cannot take in; 0 for nearly everyone */
  paidUsd: Cents;
  payments: number;
  /** expectedYtd − paid: what is still due to them if the year had run at today's amount; negative = paid more */
  balance: Cents;
}

export interface LocalHireSubtotal {
  count: number;
  monthly: Cents;
  expectedYtd: Cents;
  paid: Cents;
  balance: Cents;
}

/** A disbursement of the sub-account in the period: who it was paid to and how much (refunds negative). */
export interface LocalHirePayment {
  payee: string;
  local: Cents;
  usd: Cents;
}

/** A name as a set of words: upper case, no punctuation, and no single-letter initials ("A." says too little). */
const words = (name: string): string[] => [...new Set(name.toUpperCase().replace(/[^A-Z0-9Ñ ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1))];

/**
 * Whose payment this is, from the payee typed on it. The sheet writes "ELLA, FAULYN JANE A." and a payee may be
 * typed "Faulyn Jane Ella" or "Ella, Faulyn", so the two are compared as sets of words: they are the same person
 * when one name's words are all in the other's, with at least two words in common. A payee that fits nobody, or
 * fits two people equally well, is left unmatched rather than guessed at — it is reported, not dropped.
 */
export function matchLocalHire<T extends { name: string }>(payee: string, hires: readonly T[]): T | null {
  // typed exactly as on the sheet: no question whose it is, even when two people differ only by an initial
  const exact = hires.filter((h) => h.name.trim().toUpperCase() === payee.trim().toUpperCase());
  if (exact.length === 1) return exact[0];
  const p = words(payee);
  if (p.length < 2) return null;
  const fits = hires
    .map((h) => {
      const n = words(h.name);
      const common = n.filter((w) => p.includes(w)).length;
      // the same words exactly beats a name that merely contains them
      return { h, score: common * 2 + (n.length === p.length ? 1 : 0), ok: common >= 2 && (common === n.length || common === p.length) };
    })
    .filter((f) => f.ok);
  // "Ana Marie Cruz" is Ana Marie D. Cruz, not Ana B. Cruz; "Ana Cruz" is Ana B. Cruz. Two people the payee fits
  // equally well are left alone.
  const best = Math.max(0, ...fits.map((f) => f.score));
  const closest = fits.filter((f) => f.score === best);
  return closest.length === 1 ? closest[0].h : null;
}

export interface LocalHireSummary {
  fund: string;
  /** yyyy-mm, the last month counted */
  month: string;
  /** months counted: January to `month`, both included */
  months: number;
  /** active first, then in the order of the list */
  rows: LocalHireRow[];
  active: LocalHireSubtotal;
  inactive: LocalHireSubtotal;
  /** disbursements in the period whose payee is nobody on the list (or could be two people): not in any balance */
  unmatched: { count: number; local: Cents; usd: Cents; payees: string[] };
}

/**
 * What a sub-account's local hires should have cost from January to a month, had each been paid today's monthly
 * amount for every one of those months (Labor Attaché, 3 Dec 2026). It is a yardstick, not a record: it takes no
 * account of a rate that changed during the year or of when someone joined.
 *
 * Someone who left is counted to the month they left, that month included, and not at all if they left before the
 * year began. An inactive person with no leaving month is still counted for the whole period — the sheet does not
 * say when they went — which is why the inactive are subtotalled apart.
 */
export function localHireSummary(hires: readonly LocalHire[], fund: string, month: string, payments: readonly LocalHirePayment[] = []): LocalHireSummary {
  const months = Math.min(12, Math.max(1, Number(month.slice(5, 7)) || 1));
  const year = month.slice(0, 4);
  const monthsFor = (h: LocalHire): number => {
    if (!h.left || h.left >= month) return months;
    return h.left.slice(0, 4) < year ? 0 : Number(h.left.slice(5, 7));
  };
  const rows: LocalHireRow[] = hires
    .filter((h) => h.fund === fund)
    .map((h) => ({ ...h, monthly: monthlyFee(h), months: monthsFor(h), expectedYtd: monthlyFee(h) * monthsFor(h), paid: 0, paidUsd: 0, payments: 0, balance: 0 }))
    .sort((a, b) => Number(b.active) - Number(a.active));
  const unmatched = { count: 0, local: 0, usd: 0, payees: [] as string[] };
  for (const p of payments) {
    const row = matchLocalHire(p.payee, rows);
    if (row) { row.paid += p.local; row.paidUsd += p.usd; row.payments += 1; continue; }
    unmatched.count += 1;
    unmatched.local += p.local;
    unmatched.usd += p.usd;
    const payee = p.payee.trim() || '(no payee)';
    if (!unmatched.payees.includes(payee)) unmatched.payees.push(payee);
  }
  for (const r of rows) r.balance = r.expectedYtd - r.paid;
  const subtotal = (active: boolean): LocalHireSubtotal => rows
    .filter((r) => r.active === active)
    .reduce((t, r) => ({
      count: t.count + 1, monthly: t.monthly + r.monthly, expectedYtd: t.expectedYtd + r.expectedYtd, paid: t.paid + r.paid, balance: t.balance + r.balance,
    }), { count: 0, monthly: 0, expectedYtd: 0, paid: 0, balance: 0 });
  return { fund, month, months, rows, active: subtotal(true), inactive: subtotal(false), unmatched };
}

const LEFT_COLUMN = 'LEAVING MONTH';
const COLUMNS = ['NAME', 'STATUS', 'CLASSIFICATION', 'HOUSING ALLOWANCE', 'MEDICAL ALLOWANCE', 'BASIC SALARY', 'TOTAL SERVICE FEE'] as const;

/** One line into its cells: a separator inside double quotes belongs to the cell, "" is a quote. */
function cells(line: string, separator: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === separator) { out.push(cell.trim()); cell = ''; }
    else cell += ch;
  }
  out.push(cell.trim());
  return out;
}

/**
 * Reads the office's payslip sheet as it is exported or pasted (comma or tab separated, with its heading row):
 * NAME, STATUS, CLASSIFICATION, HOUSING ALLOWANCE, MEDICAL ALLOWANCE, BASIC SALARY, TOTAL SERVICE FEE, and
 * optionally LEAVING MONTH (yyyy-mm) for someone who has left.
 * Every problem is reported with its line, and nothing is returned unless the whole sheet reads cleanly — a total
 * that does not add up is a typing slip worth stopping for.
 */
export function parseLocalHires(text: string, funds: readonly string[]): { hires: LocalHire[]; errors: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { hires: [], errors: [] };
  // pasted from a spreadsheet the cells are tab-separated, and a name's own comma is then part of the name
  const separator = lines[0].includes('\t') ? '\t' : ',';
  const head = cells(lines[0], separator).map((h) => h.toUpperCase().replace(/\s+/g, ' '));
  const at = Object.fromEntries(COLUMNS.map((c) => [c, head.indexOf(c)])) as Record<(typeof COLUMNS)[number], number>;
  const leftAt = head.indexOf(LEFT_COLUMN);
  const missing = COLUMNS.filter((c) => c !== 'TOTAL SERVICE FEE' && at[c] < 0);
  if (missing.length) return { hires: [], errors: [`The first line must be the headings. Missing: ${missing.join(', ')}.`] };

  const hires: LocalHire[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  lines.slice(1).forEach((line, i) => {
    const c = cells(line, separator);
    const n = i + 2;
    const name = c[at.NAME] ?? '';
    const status = (c[at.STATUS] ?? '').toUpperCase();
    const fund = (c[at.CLASSIFICATION] ?? '').toUpperCase();
    const money = (col: (typeof COLUMNS)[number]) => c[at[col]] ?? '';
    const bad = (['HOUSING ALLOWANCE', 'MEDICAL ALLOWANCE', 'BASIC SALARY'] as const).filter((col) => !/^[\d,]+(\.\d{1,2})?$/.test(money(col)));
    if (!name) errors.push(`Line ${n}: the name is blank.`);
    else if (seen.has(name.toLowerCase())) errors.push(`Line ${n}: ${name} is listed twice.`);
    if (status !== 'ACTIVE' && status !== 'INACTIVE') errors.push(`Line ${n}: status must be ACTIVE or INACTIVE.`);
    if (!funds.includes(fund)) {
      errors.push(funds.length
        ? `Line ${n}: classification must be ${funds.join(' or ')}.`
        : `Line ${n}: there is no local hire sub-account yet — add one in Settings → Sub-accounts first.`);
    }
    if (bad.length) errors.push(`Line ${n}: ${bad.join(', ').toLowerCase()} must be an amount.`);
    const left = leftAt >= 0 ? c[leftAt] ?? '' : '';
    const leftBad = !!left && !/^\d{4}-(0[1-9]|1[0-2])$/.test(left);
    if (leftBad) errors.push(`Line ${n}: the leaving month must be a year and month, like 2026-07.`);
    if (!name || bad.length || leftBad) return;
    seen.add(name.toLowerCase());
    const h: LocalHire = {
      name, fund, active: status === 'ACTIVE',
      housing: toCents(money('HOUSING ALLOWANCE')), medical: toCents(money('MEDICAL ALLOWANCE')), basic: toCents(money('BASIC SALARY')), left,
    };
    const total = at['TOTAL SERVICE FEE'] >= 0 ? money('TOTAL SERVICE FEE') : '';
    if (total && toCents(total) !== monthlyFee(h)) {
      errors.push(`Line ${n}: ${name}'s total service fee is ${total}, but housing + medical + basic comes to ${formatCents(monthlyFee(h))}.`);
    }
    hires.push(h);
  });
  return errors.length ? { hires: [], errors } : { hires, errors };
}

/** The list back in the sheet's own layout, for the edit box. */
export function localHiresToCsv(hires: readonly LocalHire[]): string {
  const q = (s: string) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const m = (v: Cents) => q(formatCents(v));
  return [
    [...COLUMNS, LEFT_COLUMN].join(','),
    ...hires.map((h) => [q(h.name), h.active ? 'ACTIVE' : 'INACTIVE', h.fund, m(h.housing), m(h.medical), m(h.basic), m(monthlyFee(h)), h.left].join(',')),
  ].join('\n');
}
