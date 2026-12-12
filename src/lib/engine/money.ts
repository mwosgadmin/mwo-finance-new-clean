/**
 * Money is held as integer cents (minor units) everywhere in the engine — never floats.
 * Conversions round half away from zero, once per line (rulebook §11).
 */
export type Cents = number;

/** Round half away from zero, ignoring binary noise (1.005 * 100 -> 100.49999... is treated as 100.5). */
export function roundHalfUp(v: number): number {
  return Math.sign(v) * Math.round(Number(Math.abs(v).toPrecision(12)));
}

/** A decimal amount (number or "1,234.56") to cents. Blank or invalid -> 0. */
export function toCents(x: unknown): Cents {
  if (x === null || x === undefined) return 0;
  const n = typeof x === 'number' ? x : Number(String(x).replace(/,/g, '').trim() || 'NaN');
  return Number.isFinite(n) ? roundHalfUp(n * 100) : 0;
}

/** local cents -> USD cents at a rate quoted as local currency per 1 USD. */
export function localToUsd(local: Cents, localPerUsd: number): Cents {
  return localPerUsd > 0 ? roundHalfUp(local / localPerUsd) : 0;
}

/** USD cents -> local cents at a rate quoted as local currency per 1 USD. */
export function usdToLocal(usd: Cents, localPerUsd: number): Cents {
  return localPerUsd > 0 ? roundHalfUp(usd * localPerUsd) : 0;
}

export const sumCents = (xs: readonly Cents[]): Cents => xs.reduce((a, b) => a + b, 0);

/** 1234567 -> "12,345.67"; negatives in parentheses unless parens is false. */
export function formatCents(c: Cents, opts: { parens?: boolean } = {}): string {
  const s = (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (c >= 0) return s;
  return opts.parens === false ? `-${s}` : `(${s})`;
}
