/**
 * Adds (or reactivates) users on the approved list of the database in DATABASE_URL.
 *   npm run db:users -- "Juan Dela Cruz|juan.delacruz@example.gov.ph|ADMIN" "Maria Santos|maria.santos@example.gov.ph|STAFF"
 * Usually not needed: AUTH_BOOTSTRAP_ADMIN makes the first Admin on first sign-in, and that Admin adds everyone
 * else in the app (Settings → Users & access).
 * Local settings only (.env.local); for the live database pass --env-file=.env.production.local to tsx.
 */
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd(), true);

async function main() {
  const specs = process.argv.slice(2);
  if (!specs.length) throw new Error('Give users as "Name|email|ADMIN, STAFF or VIEWER".');
  const { openDb, closeDb } = await import('../src/lib/db/client');
  const { upsertUser } = await import('../src/lib/db/users');
  const { assertWritableDb } = await import('./guard');
  const { db, kind } = await openDb();
  assertWritableDb(kind, 'adding or changing users');
  for (const spec of specs) {
    const [name, email, role] = spec.split('|').map((s) => s.trim());
    if (!email?.includes('@') || !['ADMIN', 'STAFF', 'VIEWER'].includes((role ?? '').toUpperCase())) throw new Error(`Bad user: "${spec}"`);
    await upsertUser(db, { name, email, role: role.toUpperCase() as 'ADMIN' | 'STAFF' | 'VIEWER' });
    console.log(`${kind}: ${email} — ${role.toUpperCase()}`);
  }
  await closeDb();
}

main().catch((e) => { console.error(e); process.exit(1); });
