/**
 * Sign-in: Google accounts on the approved list (app_users). In local development only, AUTH_DEV_LOGIN=1 adds an
 * email-only login for accounts already on the list — it can never switch on in production.
 *
 * A new post has nobody on the list: AUTH_BOOTSTRAP_ADMIN names the first Admin, who is added on first sign-in
 * while there is no Admin yet (docs: README → Setting up a new post). Everyone else is added in Settings → Users.
 */
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { authConfig } from './auth.config';
import { bootstrapAdmin, findActiveUser } from './lib/db/users';
import { getDb } from './lib/db/client';

export const devLoginEnabled = process.env.NODE_ENV !== 'production' && process.env.AUTH_DEV_LOGIN === '1';
export const googleLoginEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

async function approved(email: unknown, name = '') {
  const e = String(email ?? '').trim().toLowerCase();
  if (!e) return null;
  const db = await getDb();
  return (await findActiveUser(db, e)) ?? bootstrapAdmin(db, e, process.env.AUTH_BOOTSTRAP_ADMIN, name);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    ...authConfig.providers,
    ...(devLoginEnabled
      ? [Credentials({
          id: 'dev',
          name: 'Development login',
          credentials: { email: { label: 'Email', type: 'email' } },
          async authorize(credentials) {
            const user = await approved(credentials?.email);
            return user ? { email: user.email, name: user.name || user.email } : null;
          },
        })]
      : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    // accounts that are not on the approved list, or are deactivated, are turned away
    async signIn({ user }) {
      return Boolean(await approved(user.email, user.name ?? ''));
    },
  },
});
