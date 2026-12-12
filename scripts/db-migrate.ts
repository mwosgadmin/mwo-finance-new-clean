/**
 * Applies the SQL migrations in ./drizzle to the database in DATABASE_URL (PGlite locally, Neon on Vercel).
 * Local settings only (.env.local); on Vercel DATABASE_URL comes from the project's environment variables.
 */
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd(), true);

async function main() {
  // on Vercel the books must live in Neon: without DATABASE_URL the app would fall back to a throwaway local folder
  const url = process.env.DATABASE_URL ?? '';
  if (process.env.VERCEL && (!url || url.startsWith('pglite:'))) {
    console.error('DATABASE_URL is not set. Connect a Neon database to this Vercel project (Storage → Neon), then redeploy. See README → Deploy it.');
    process.exit(1);
  }
  const { openDb, closeDb } = await import('../src/lib/db/client');
  const { assertWritableDb } = await import('./guard');
  const { db, kind } = await openDb();
  assertWritableDb(kind, 'applying migrations', { allowOnVercel: true });
  if (kind === 'neon') {
    const { migrate } = await import('drizzle-orm/neon-serverless/migrator');
    await migrate(db as never, { migrationsFolder: './drizzle' });
  } else {
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    await migrate(db as never, { migrationsFolder: './drizzle' });
  }
  console.log(`Migrations applied (${kind}).`);
  await closeDb();
}

main().catch((e) => { console.error(e); process.exit(1); });
