/** Display helpers shared by server pages and client charts. Amounts arrive in cents. */
import { formatCents } from './engine/money';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const monthShort = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
export const monthLong = (month: string) => `${MONTHS_LONG[Number(month.slice(5, 7)) - 1] ?? month} ${month.slice(0, 4)}`;

/** "12,345.67" / "(12,345.67)" */
export const usd = (cents: number) => formatCents(cents);

/** "57.3%" of a whole; "—" when there is no whole to measure against */
export const percentOf = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '—');

/** An FX rate as it is written on the reports: local currency per USD to four decimals (1.2780, never 1.278). */
export const rate = (r: number | null | undefined) => (r === null || r === undefined || Number.isNaN(r) ? '' : r.toFixed(4));

/** Axis labels: 0 / 250K / 1.2M */
export function compactUsd(cents: number): string {
  const v = cents / 100;
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '')}K`;
  return v.toFixed(0);
}

/** Clean ticks from zero (or the lowest negative value) to the highest value. */
export function niceScale(values: number[], count = 4): { min: number; max: number; ticks: number[] } {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const raw = (hi - lo || 100) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 1e6; v += step) ticks.push(Math.round(v));
  return { min, max, ticks };
}
