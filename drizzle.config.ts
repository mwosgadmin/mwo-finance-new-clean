import { defineConfig } from 'drizzle-kit';

// `npm run db:generate` writes SQL migrations to ./drizzle from the schema; `npm run db:migrate` applies them to
// whichever database DATABASE_URL points at (PGlite locally, Neon on Vercel).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/lib/db/schema.ts',
  out: './drizzle',
});
