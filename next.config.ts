import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // PGlite (local Postgres) ships WebAssembly and data files; load it from node_modules instead of bundling it.
  serverExternalPackages: ['@electric-sql/pglite'],
};

export default nextConfig;
