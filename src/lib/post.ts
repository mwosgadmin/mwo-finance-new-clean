/**
 * The post's own settings (Settings → Post & currency): who the books belong to, the local currency cash is held in,
 * the time zone the office works in, and the first year the books cover. Plain values, safe on server and client.
 */

export const POST_SETTING_KEYS = ['postName', 'localCurrency', 'timeZone', 'booksOpenYear'] as const;
export type PostSettingKey = (typeof POST_SETTING_KEYS)[number];

export interface PostSettings {
  /** e.g. "MWO Singapore": the sidebar, the sign-in page and the browser tab */
  postName: string;
  /** ISO 4217 code of the cash held besides USD, e.g. SGD; '' until set */
  localCurrency: string;
  /** IANA time zone, e.g. Asia/Singapore: decides what "today" is for new entries and liquidation months */
  timeZone: string;
  /** the first year the Ledger covers; null until set (then the year of the earliest entry, else this year) */
  booksOpenYear: number | null;
}

/** Until a time zone is set the app works in UTC, and the Overview asks an Admin to set it. */
export const DEFAULT_TIME_ZONE = 'UTC';
export const DEFAULT_POST_NAME = 'MWO';

export const emptyPostSettings = (): PostSettings => ({ postName: '', localCurrency: '', timeZone: '', booksOpenYear: null });

export function postSettingsFrom(values: Partial<Record<PostSettingKey, string>>): PostSettings {
  const year = Number(values.booksOpenYear);
  return {
    postName: values.postName?.trim() ?? '',
    localCurrency: values.localCurrency?.trim().toUpperCase() ?? '',
    timeZone: values.timeZone?.trim() ?? '',
    booksOpenYear: Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null,
  };
}

/** The name shown for the post. */
export const postTitle = (s: Pick<PostSettings, 'postName'>): string => s.postName || DEFAULT_POST_NAME;

/** How local-currency amounts are labelled: the currency code, or "Local" until one is set. */
export const currencyLabel = (s: Pick<PostSettings, 'localCurrency'>): string => s.localCurrency || 'Local';

/** The time zone in force: the one set, when it is a real one, else UTC. */
export function timeZoneOf(s: Pick<PostSettings, 'timeZone'>): string {
  return s.timeZone && isTimeZone(s.timeZone) ? s.timeZone : DEFAULT_TIME_ZONE;
}

export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Today's date (yyyy-mm-dd) at the post — not on the server, which runs in UTC. */
export const todayIn = (timeZone: string, now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** A moment as the office reads it: "12 Dec 2026, 3:04 pm" in the post's time zone. */
export const dateTimeIn = (timeZone: string, d: Date): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(d);

/** Every IANA time zone the runtime knows, for the settings dropdown. */
export function timeZones(): string[] {
  const all = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  return all.includes('UTC') ? all : ['UTC', ...all];
}

/** Which settings still need an Admin before the books can be used properly. */
export function missingPostSettings(s: PostSettings): string[] {
  const missing: string[] = [];
  if (!s.postName) missing.push('the post name');
  if (!s.localCurrency) missing.push('the local currency');
  if (!s.timeZone) missing.push('the time zone');
  if (!s.booksOpenYear) missing.push('the first year of the books');
  return missing;
}

/** The first year the books cover: as set, else the year of the earliest entry, else this year at the post. */
export function booksOpenYearOf(s: Pick<PostSettings, 'booksOpenYear'>, earliestEntryDate: string | undefined, today: string): number {
  if (s.booksOpenYear) return s.booksOpenYear;
  const y = Number(earliestEntryDate?.slice(0, 4));
  return Number.isInteger(y) && y > 2000 ? y : Number(today.slice(0, 4));
}
