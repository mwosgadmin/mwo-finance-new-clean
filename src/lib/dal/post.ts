import 'server-only';
import { cache } from 'react';
import { readPostSettings } from '@/lib/db/books';
import { getDb } from '@/lib/db/client';
import { countLocalCurrencyEntries, writePostSettings } from '@/lib/db/settings';
import {
  currencyLabel, isTimeZone, POST_SETTING_KEYS, postSettingsFrom, timeZoneOf, todayIn, type PostSettingKey, type PostSettings,
} from '@/lib/post';
import { requireAdmin } from './session';

/**
 * The post's settings. Not guarded: the post's name, currency and time zone are what the sign-in page and every
 * page header show, and none of them is confidential.
 */
export const getPostSettings = cache(async (): Promise<PostSettings> => readPostSettings(await getDb()));

/** Today's date at the post (yyyy-mm-dd), in the time zone set in Settings — never the server's own clock date. */
export const postToday = cache(async (): Promise<string> => todayIn(timeZoneOf(await getPostSettings())));

/** The label for local-currency amounts: SGD, MYR … ("Local" until one is set). */
export const getCurrencyLabel = cache(async (): Promise<string> => currencyLabel(await getPostSettings()));

export class PostSettingsError extends Error {}

type Raw = Record<string, unknown>;
const str = (raw: Raw, key: string, max: number) => (typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, max) : '');

/** Admins only. Every change is kept in the history with what it was before. */
export async function savePostSettings(raw: Raw): Promise<{ currencyChanged: boolean; relabelled: number }> {
  const admin = await requireAdmin();
  const next = postSettingsFrom(Object.fromEntries(POST_SETTING_KEYS.map((k) => [k, str(raw, k, 80)])) as Record<PostSettingKey, string>);
  if (!next.postName) throw new PostSettingsError('Enter the post name, e.g. MWO Singapore.');
  if (!/^[A-Z]{3}$/.test(next.localCurrency)) throw new PostSettingsError('Enter the local currency as its three-letter code, e.g. SGD, MYR or HKD.');
  if (next.localCurrency === 'USD') throw new PostSettingsError('The local currency is the cash held besides USD — choose the currency of the host country.');
  if (!next.timeZone || !isTimeZone(next.timeZone)) throw new PostSettingsError('Choose the time zone from the list.');
  const yearRaw = str(raw, 'booksOpenYear', 4);
  if (!next.booksOpenYear) throw new PostSettingsError(yearRaw ? 'Enter the first year of the books as a year, e.g. 2027.' : 'Enter the first year of the books.');
  const db = await getDb();
  const before = await readPostSettings(db);
  const currencyChanged = !!before.localCurrency && before.localCurrency !== next.localCurrency;
  // the reason is required only when the currency changes on books that already hold local-currency amounts
  const relabelled = currencyChanged ? await countLocalCurrencyEntries(db) : 0;
  const reason = str(raw, 'reason', 300);
  if (relabelled && !reason) {
    throw new PostSettingsError(
      `${relabelled} entries are already in ${before.localCurrency}. Changing the currency relabels them as ${next.localCurrency} — their amounts and rates do not change. Say why in the reason box to go ahead.`,
    );
  }
  await writePostSettings(db, before, next, admin.email, reason);
  return { currencyChanged, relabelled };
}

/** The Post & currency page: the settings, and how many entries already carry local-currency amounts. */
export async function getPostSettingsForEdit(): Promise<{ settings: PostSettings; localEntries: number; today: string }> {
  await requireAdmin();
  const db = await getDb();
  const [settings, localEntries] = await Promise.all([readPostSettings(db), countLocalCurrencyEntries(db)]);
  return { settings, localEntries, today: todayIn(timeZoneOf(settings)) };
}

/** The post's time zone (UTC until one is set). */
export const getTimeZone = cache(async (): Promise<string> => timeZoneOf(await getPostSettings()));
