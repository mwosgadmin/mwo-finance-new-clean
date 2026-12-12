/** The post's settings: "today" is the post's date, not the server's, and the currency is only a label. */
import { describe, expect, it } from 'vitest';
import { booksOpenYearOf, currencyLabel, missingPostSettings, postSettingsFrom, timeZoneOf, todayIn } from '../src/lib/post';

describe('the post time zone', () => {
  // 20:30 UTC on 12 Dec is already 13 Dec in Singapore and still 12 Dec in New York
  const evening = new Date('2026-12-12T20:30:00Z');
  it('decides the date of a new entry', () => {
    expect(todayIn('Asia/Singapore', evening)).toBe('2026-12-13');
    expect(todayIn('UTC', evening)).toBe('2026-12-12');
    expect(todayIn('America/New_York', evening)).toBe('2026-12-12');
    expect(todayIn('Asia/Riyadh', new Date('2026-12-31T21:15:00Z'))).toBe('2027-01-01');
  });
  it('falls back to UTC until a real one is set', () => {
    expect(timeZoneOf({ timeZone: '' })).toBe('UTC');
    expect(timeZoneOf({ timeZone: 'Not/AZone' })).toBe('UTC');
    expect(timeZoneOf({ timeZone: 'Asia/Hong_Kong' })).toBe('Asia/Hong_Kong');
  });
});

describe('the post settings', () => {
  it('reads what is stored, tidied', () => {
    expect(postSettingsFrom({ postName: ' MWO Kuala Lumpur ', localCurrency: 'myr', timeZone: 'Asia/Kuala_Lumpur', booksOpenYear: '2027' }))
      .toEqual({ postName: 'MWO Kuala Lumpur', localCurrency: 'MYR', timeZone: 'Asia/Kuala_Lumpur', booksOpenYear: 2027 });
    expect(postSettingsFrom({ booksOpenYear: 'soon' }).booksOpenYear).toBeNull();
  });
  it('labels local amounts with the currency, and says what is still to set', () => {
    expect(currencyLabel({ localCurrency: 'HKD' })).toBe('HKD');
    expect(currencyLabel({ localCurrency: '' })).toBe('Local');
    expect(missingPostSettings(postSettingsFrom({ postName: 'MWO Macau' }))).toEqual(['the local currency', 'the time zone', 'the first year of the books']);
  });
  it('opens the books in the year set, else the year of the first entry, else this year', () => {
    expect(booksOpenYearOf({ booksOpenYear: 2027 }, '2026-05-01', '2028-01-01')).toBe(2027);
    expect(booksOpenYearOf({ booksOpenYear: null }, '2026-05-01', '2028-01-01')).toBe(2026);
    expect(booksOpenYearOf({ booksOpenYear: null }, undefined, '2028-01-01')).toBe(2028);
  });
});
