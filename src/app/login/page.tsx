import Image from 'next/image';
import { redirect } from 'next/navigation';
import { devLoginEnabled, googleLoginEnabled } from '@/auth';
import { getPostSettings } from '@/lib/dal/post';
import { getCurrentUser } from '@/lib/dal/session';
import { postTitle } from '@/lib/post';
import { signInForDevelopment, signInWithGoogle } from './actions';
import logo from '../../../public/logo.png';

const MESSAGES: Record<string, string> = {
  AccessDenied: 'This account is not on the approved list. Ask an Admin to add it.',
  CredentialsSignin: 'This account is not on the approved list. Ask an Admin to add it.',
  Configuration: 'Sign-in is not set up correctly. Contact the Admin.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getCurrentUser()) redirect('/');
  const { error } = await searchParams;
  const message = error ? MESSAGES[error] ?? 'Sign-in failed. Please try again.' : null;
  const post = postTitle(await getPostSettings());

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="relative w-full max-w-sm overflow-hidden rounded-xl border border-line bg-surface p-8 shadow-sm">
        <div aria-hidden className="brand-strip absolute inset-x-0 top-0 h-1.5" />
        <div className="mb-6">
          <Image src={logo} alt="" width={72} height={72} loading="eager" className="mb-4" />
          <div className="text-xs uppercase tracking-wide text-muted">{post}</div>
          <h1 className="mt-1 text-xl font-semibold">Finance</h1>
          <p className="mt-2 text-sm text-ink-2">Sign in with an approved account.</p>
        </div>

        {message && (
          <p role="alert" className="mb-4 flex gap-2 rounded-md border border-line px-3 py-2 text-sm">
            <span aria-hidden className="text-critical">⚠</span>
            <span>{message}</span>
          </p>
        )}

        {googleLoginEnabled ? (
          <form action={signInWithGoogle}>
            <button type="submit" className="w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">
              Sign in with Google
            </button>
          </form>
        ) : (
          <p className="rounded-md border border-dashed border-line px-3 py-2 text-sm text-ink-2">
            Google sign-in is not configured yet.
          </p>
        )}

        {devLoginEnabled && (
          <form action={signInForDevelopment} className="mt-6 border-t border-line pt-6">
            <label htmlFor="email" className="block text-xs font-medium text-ink-2">Development login (this computer only)</label>
            <input id="email" name="email" type="email" required placeholder="approved@email" className="mt-2 w-full rounded-md border border-line bg-page px-3 py-2 text-sm" />
            <button type="submit" className="mt-3 w-full rounded-md border border-line px-4 py-2 text-sm hover:bg-page">Sign in</button>
          </form>
        )}
      </div>
    </main>
  );
}
