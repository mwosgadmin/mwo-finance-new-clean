/**
 * The part of the sign-in configuration that runs on every request (proxy.ts): no database here.
 * Whether an account is on the approved list is checked at sign-in (auth.ts) and again on every data access
 * (src/lib/dal/session.ts).
 */
import type { NextAuthConfig } from 'next-auth';
import Google from 'next-auth/providers/google';

const PUBLIC_PATHS = ['/login', '/api/auth'];

export const authConfig = {
  pages: { signIn: '/login', error: '/login' },
  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
  providers: process.env.AUTH_GOOGLE_ID ? [Google] : [],
  callbacks: {
    authorized({ auth, request }) {
      const path = request.nextUrl.pathname;
      if (PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return true;
      return Boolean(auth?.user?.email);
    },
  },
} satisfies NextAuthConfig;
