/** The Local Hire payslip sheet and the year it implies. Made-up people only. */
import { describe, expect, it } from 'vitest';
import { localHireSummary, localHiresToCsv, matchLocalHire, parseLocalHires, toCents } from '../src/lib/engine';

const c = toCents;
/** the post's local hire sub-accounts (category LOCAL_HIRE) */
const FUNDS = ['LH-REG', 'LH-ATN'];
const SHEET = `NAME,STATUS,CLASSIFICATION,HOUSING ALLOWANCE,MEDICAL ALLOWANCE,BASIC SALARY,TOTAL SERVICE FEE
"CRUZ, ANA B.",ACTIVE,LH-REG,500.00,117.13,"2,700.00","3,317.13"
"REYES, BEN C.",INACTIVE,LH-REG,500.00,107.85,"2,400.00","3,007.85"
"SANTOS, CARA D.",ACTIVE,LH-ATN,500.00,94.46,"2,600.00","3,194.46"`;

describe('the payslip sheet', () => {
  it('reads names with commas, amounts with thousands separators, and the sub-account', () => {
    const { hires, errors } = parseLocalHires(SHEET, FUNDS);
    expect(errors).toEqual([]);
    expect(hires).toEqual([
      { name: 'CRUZ, ANA B.', fund: 'LH-REG', active: true, housing: c(500), medical: c(117.13), basic: c(2700), left: '' },
      { name: 'REYES, BEN C.', fund: 'LH-REG', active: false, housing: c(500), medical: c(107.85), basic: c(2400), left: '' },
      { name: 'SANTOS, CARA D.', fund: 'LH-ATN', active: true, housing: c(500), medical: c(94.46), basic: c(2600), left: '' },
    ]);
  });

  it('reads the same sheet pasted from a spreadsheet (tabs), and writes it back as it was', () => {
    const tabbed = 'NAME\tSTATUS\tCLASSIFICATION\tHOUSING ALLOWANCE\tMEDICAL ALLOWANCE\tBASIC SALARY\tTOTAL SERVICE FEE\nCRUZ, ANA B.\tactive\tlh-reg\t500.00\t117.13\t2,700.00\t3,317.13';
    expect(parseLocalHires(tabbed, FUNDS).hires).toEqual([parseLocalHires(SHEET, FUNDS).hires[0]]);
    // written back with the leaving-month column, and that reads to the same list
    const written = localHiresToCsv(parseLocalHires(SHEET, FUNDS).hires);
    expect(written.split('\n')[0]).toBe('NAME,STATUS,CLASSIFICATION,HOUSING ALLOWANCE,MEDICAL ALLOWANCE,BASIC SALARY,TOTAL SERVICE FEE,LEAVING MONTH');
    expect(parseLocalHires(written, FUNDS).hires).toEqual(parseLocalHires(SHEET, FUNDS).hires);
  });

  it('refuses the whole sheet when a line does not read, and says which', () => {
    const bad = SHEET.replace('"3,317.13"', '"3,417.13"').replace('INACTIVE', 'LEFT').replace('LH-ATN', 'MOOE') + '\n"CRUZ, ANA B.",ACTIVE,LH-REG,1,1,x,';
    const { hires, errors } = parseLocalHires(bad, FUNDS);
    expect(hires).toEqual([]);
    expect(errors).toEqual([
      'Line 2: CRUZ, ANA B.\'s total service fee is 3,417.13, but housing + medical + basic comes to 3,317.13.',
      'Line 3: status must be ACTIVE or INACTIVE.',
      'Line 4: classification must be LH-REG or LH-ATN.',
      'Line 5: CRUZ, ANA B. is listed twice.',
      'Line 5: basic salary must be an amount.',
    ]);
    expect(parseLocalHires('NAME,STATUS\nX,ACTIVE', FUNDS).errors[0]).toMatch(/Missing: CLASSIFICATION/);
    expect(parseLocalHires('', FUNDS)).toEqual({ hires: [], errors: [] });
  });
});

describe('what the year should have cost', () => {
  const { hires } = parseLocalHires(SHEET, FUNDS);
  it('is the monthly fee for every month from January to the month chosen', () => {
    const s = localHireSummary(hires, 'LH-REG', '2026-12');
    expect(s.months).toBe(12);
    expect(s.rows.map((r) => [r.name, r.monthly, r.expectedYtd])).toEqual([
      ['CRUZ, ANA B.', c(3317.13), c(39805.56)],
      ['REYES, BEN C.', c(3007.85), c(36094.2)],
    ]);
    expect(s.active).toMatchObject({ count: 1, monthly: c(3317.13), expectedYtd: c(39805.56) });
    expect(s.inactive).toMatchObject({ count: 1, monthly: c(3007.85), expectedYtd: c(36094.2) });
  });
  it('counts only the sub-account asked for, and only the months so far', () => {
    const s = localHireSummary(hires, 'LH-ATN', '2026-03');
    expect(s.rows.map((r) => r.name)).toEqual(['SANTOS, CARA D.']);
    expect(s.active.expectedYtd).toBe(c(9583.38));
    expect(s.inactive.count).toBe(0);
  });
});

describe('balance: the year to date less what was disbursed to the person', () => {
  const { hires } = parseLocalHires(SHEET + '\n"CRUZ, ANA MARIE D.",ACTIVE,LH-REG,500.00,100.00,"2,000.00","2,600.00"', FUNDS);
  it('knows a person however the payee was typed, and never guesses between two', () => {
    const who = (payee: string) => matchLocalHire(payee, hires)?.name ?? null;
    expect(who('REYES, BEN C.')).toBe('REYES, BEN C.');
    expect(who('Ben Reyes')).toBe('REYES, BEN C.');
    expect(who('reyes ben')).toBe('REYES, BEN C.');
    expect(who('Ana Marie Cruz')).toBe('CRUZ, ANA MARIE D.');
    expect(who('Ana Cruz')).toBe('CRUZ, ANA B.');
    expect(who('CRUZ, ANA B.')).toBe('CRUZ, ANA B.');
    // two people the payee fits equally well: not guessed
    const twins = [{ name: 'CRUZ, ANA B.' }, { name: 'CRUZ, ANA D.' }];
    expect(matchLocalHire('Ana Cruz', twins)).toBeNull();
    expect(matchLocalHire('CRUZ, ANA D.', twins)?.name).toBe('CRUZ, ANA D.');
    expect(who('Reyes')).toBeNull();
    expect(who('SP Services')).toBeNull();
    expect(who('')).toBeNull();
  });
  it('sums each person’s payments, takes refunds off, and reports what fits nobody', () => {
    const s = localHireSummary(hires, 'LH-REG', '2026-02', [
      { payee: 'Ben Reyes', local: c(3007.85), usd: 0 },
      { payee: 'REYES, BEN C.', local: c(3007.85), usd: 0 },
      { payee: 'REYES, BEN C.', local: c(-100), usd: 0 },
      { payee: 'CRUZ, ANA B.', local: c(7000), usd: c(50) },
      { payee: 'Local hires, February', local: c(900), usd: 0 },
      { payee: '', local: c(10), usd: 0 },
    ]);
    const row = (name: string) => s.rows.find((r) => r.name === name)!;
    expect([row('REYES, BEN C.').paid, row('REYES, BEN C.').payments, row('REYES, BEN C.').balance]).toEqual([c(5915.7), 3, c(100)]);
    // paid more than two months' worth: the balance goes negative; the USD is shown apart, not converted
    expect([row('CRUZ, ANA B.').paid, row('CRUZ, ANA B.').paidUsd, row('CRUZ, ANA B.').balance]).toEqual([c(7000), c(50), c(-365.74)]);
    expect(row('CRUZ, ANA MARIE D.').balance).toBe(c(5200));
    expect(s.active).toMatchObject({ count: 2, paid: c(7000), balance: c(4834.26) });
    expect(s.inactive).toMatchObject({ count: 1, paid: c(5915.7), balance: c(100) });
    expect(s.unmatched).toEqual({ count: 2, local: c(910), usd: 0, payees: ['Local hires, February', '(no payee)'] });
  });
});

describe('someone who left is counted to the month they left', () => {
  const sheet = (left: string) => `NAME,STATUS,CLASSIFICATION,HOUSING ALLOWANCE,MEDICAL ALLOWANCE,BASIC SALARY,TOTAL SERVICE FEE,LEAVING MONTH
"REYES, BEN C.",INACTIVE,LH-REG,500.00,107.85,"2,400.00","3,007.85",${left}`;
  const ytd = (left: string, month: string) => {
    const r = localHireSummary(parseLocalHires(sheet(left), FUNDS).hires, 'LH-REG', month).rows[0];
    return [r.months, r.expectedYtd];
  };
  it('that month included', () => {
    expect(ytd('2026-01', '2026-12')).toEqual([1, c(3007.85)]);
    expect(ytd('2026-07', '2026-12')).toEqual([7, c(21054.95)]);
  });
  it('never beyond the month chosen, nothing if they left before the year, the whole period if no month is given', () => {
    expect(ytd('2026-07', '2026-03')).toEqual([3, c(9023.55)]);
    expect(ytd('2025-11', '2026-12')).toEqual([0, 0]);
    expect(ytd('2027-02', '2026-12')).toEqual([12, c(36094.2)]);
    expect(ytd('', '2026-12')).toEqual([12, c(36094.2)]);
  });
  it('refuses a leaving month that is not a year and month', () => {
    expect(parseLocalHires(sheet('July'), FUNDS).errors).toEqual(['Line 2: the leaving month must be a year and month, like 2026-07.']);
  });
});
