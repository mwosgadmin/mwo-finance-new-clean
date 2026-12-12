import { FUND_CATEGORIES, SYSTEM_FUNDS, VF_POOL, type Books, type Fund, type FundCategory } from './types';

/** A sub-account's category; a blank or unknown one reads as OTHER (CDRec only). */
export function fundCategory(fund: Pick<Fund, 'id' | 'category'> | undefined): FundCategory {
  if (!fund) return 'OTHER';
  if ((SYSTEM_FUNDS as readonly string[]).includes(fund.id)) return 'SYSTEM';
  const c = fund.category.toUpperCase();
  return (FUND_CATEGORIES as readonly string[]).includes(c) ? (c as FundCategory) : 'OTHER';
}

export const findFund = (books: Pick<Books, 'funds'>, id: string): Fund | undefined => books.funds.find((f) => f.id === id);

export const isSystemFund = (id: string): boolean => (SYSTEM_FUNDS as readonly string[]).includes(id);

/** The sub-account a payment is charged to: payments out of the VF pool's bank carry it in chargeFund. */
export const chargedFund = (e: { fromFund: string; chargeFund: string }): string => (e.fromFund === VF_POOL ? e.chargeFund : e.fromFund);

/** Local hire sub-accounts: their pages show the staff list, and local hires can be assigned to them. */
export const localHireFunds = (books: Pick<Books, 'funds'>): string[] =>
  books.funds.filter((f) => fundCategory(f) === 'LOCAL_HIRE').map((f) => f.id);
