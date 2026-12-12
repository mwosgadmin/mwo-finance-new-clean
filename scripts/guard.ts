/**
 * Guard for every script that writes to the books.
 *
 * DATABASE_URL may point at the live (Neon) database even in .env.local — the local dev server is deliberately
 * pointed at live so it shows the real figures. A script must therefore never assume "local" means a throwaway
 * database: writing to Neon needs `--live` on the command line, typed deliberately each time.
 */
export function assertWritableDb(kind: string, what: string, opts: { allowOnVercel?: boolean } = {}): void {
  if (kind !== 'neon') return;
  if (opts.allowOnVercel && process.env.VERCEL) return; // Vercel's own build applies migrations
  if (process.argv.includes('--live')) {
    console.warn(`! writing to the LIVE database: ${what}`);
    return;
  }
  console.error(
    `Refusing to write to the LIVE (Neon) database: ${what}.\n` +
      'DATABASE_URL points at Neon — .env.local may do so too. Add --live if that is really intended.',
  );
  process.exit(1);
}
