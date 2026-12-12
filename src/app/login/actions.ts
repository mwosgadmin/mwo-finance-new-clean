'use server';

import { AuthError } from 'next-auth';
import { redirect } from 'next/navigation';
import { devLoginEnabled, signIn } from '@/auth';

export async function signInWithGoogle() {
  await signIn('google', { redirectTo: '/' });
}

/** Local development only (see auth.ts); still limited to accounts on the approved list. */
export async function signInForDevelopment(formData: FormData) {
  if (!devLoginEnabled) redirect('/login?error=Configuration');
  try {
    await signIn('dev', { email: String(formData.get('email') ?? ''), redirectTo: '/' });
  } catch (e) {
    if (e instanceof AuthError) redirect(`/login?error=${e.type}`);
    throw e;
  }
}
