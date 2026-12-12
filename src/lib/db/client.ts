/**
 * One database for the app and the scripts.
 *   DATABASE_URL=postgres://…        -> Neon (Vercel), over WebSockets so transactions work
 *   DATABASE_URL=pglite:./data/pglite -> PGlite, Postgres in-process for local work (the default)
 * Not marked server-only so the Node scripts can use it; app code reaches it through src/lib/dal.
 */
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type DbKind = 'neon' | 'pglite';

interface Opened {
  db: Db;
  kind: DbKind;
  close: () => Promise<void>;
}

let opened: Promise<Opened> | null = null;

async function open(): Promise<Opened> {
  const url = process.env.DATABASE_URL ?? '';
  if (url && !url.startsWith('pglite:')) {
    const { Pool } = await import('@neondatabase/serverless');
    const { drizzle } = await import('drizzle-orm/neon-serverless');
    const pool = new Pool({ connectionString: url });
    return { db: drizzle(pool, { schema }) as unknown as Db, kind: 'neon', close: () => pool.end() };
  }
  const dir = url.startsWith('pglite:') ? url.slice('pglite:'.length) : './data/pglite';
  const { mkdirSync } = await import('node:fs');
  mkdirSync(dir, { recursive: true }); // PGlite does not create parent folders
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const client = new PGlite(dir);
  return { db: drizzle(client, { schema }) as unknown as Db, kind: 'pglite', close: () => client.close() };
}

export function openDb(): Promise<Opened> {
  opened ??= open();
  return opened;
}

export async function getDb(): Promise<Db> {
  return (await openDb()).db;
}

export async function closeDb(): Promise<void> {
  if (!opened) return;
  const o = await opened;
  opened = null;
  await o.close();
}
