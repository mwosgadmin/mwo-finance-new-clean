import { accountLabeller } from '@/components/ledger';
import { authorityStatus, entryAccounts, fundCategory, statementMatches, type Books } from '@/lib/engine';
import { currencyLabel } from '@/lib/post';

/** Choices for the entry form. Only this data reaches the browser. */
export interface EntryFormOptions {
  funds: { id: string; name: string }[];
  authorities: { ref: string; type: string; fund: string; purpose: string; status: string }[];
  uacs: { id: string; code: string; name: string }[];
  /** statement lines not yet fully posted, plus the entry's own line */
  statementLines: { id: string; account: string; date: string; description: string; amount: number }[];
  programs: { id: string; name: string }[];
  payors: string[];
  /** liquidation months an Admin has locked: nothing new can be reported in them */
  lockedMonths: string[];
  /** every account an entry can name, labelled: the post's bank accounts, cash on hand and outside */
  accounts: { id: string; label: string }[];
  /** the local currency's label (SGD, MYR …) */
  currency: string;
  /** AKSYON Fund sub-accounts: their expenses are coded to an AF column, not a UACS category */
  afFunds: string[];
}

export function entryFormOptions(books: Books, keepLine = '', payors: string[] = []): EntryFormOptions {
  const currency = currencyLabel({ localCurrency: books.localCurrency });
  const label = accountLabeller(books.accounts, currency);
  return {
    accounts: entryAccounts(books).map((id) => ({ id, label: id === 'EXTERNAL' ? 'Outside (payee, Home Office, the bank)' : label(id) })),
    currency,
    afFunds: books.funds.filter((f) => fundCategory(f) === 'AF').map((f) => f.id),
    lockedMonths: books.lockedMonths,
    programs: books.programs.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name })),
    payors,
    funds: books.funds.map((f) => ({ id: f.id, name: f.name })).sort((a, b) => a.name.localeCompare(b.name)),
    authorities: authorityStatus(books)
      .filter((a) => a.status !== 'SUPERSEDED')
      .map((a) => ({ ref: a.ref, type: a.type, fund: a.fund, purpose: a.purpose, status: a.status }))
      .sort((a, b) => a.ref.localeCompare(b.ref)),
    uacs: books.uacs.filter((u) => u.active).map((u) => ({ id: u.id, code: u.code, name: u.name })),
    statementLines: statementMatches(books)
      .filter((m) => m.state !== 'MATCHED' || m.line.id === keepLine)
      .map((m) => ({ id: m.line.id, account: m.line.account, date: m.line.date, description: m.line.description, amount: Math.abs(m.amount) })),
  };
}
