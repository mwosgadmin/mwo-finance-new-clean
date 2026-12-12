/**
 * What every server action does around its own work: run it, refresh the pages that read what it changed, and turn
 * the outcome into the message the form shows.
 */
import 'server-only';
import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';

/** What a form shows once it is sent: what was done, or what went wrong and in which fields. */
export type FormState = { ok?: string; error?: string; fieldErrors?: Record<string, string> } | undefined;

/** An error class whose messages are written for the person filling in the form. */
export type ShownError = abstract new (...args: never[]) => Error;

/** Balances, cards, checks, lists and reports all read the books and the settings: a change refreshes every page. */
export const refreshAll = () => revalidatePath('/', 'layout');

/** The form's message for an error: its own words when it is one of `shown`, otherwise logged and a generic line. */
export function formError(e: unknown, shown: readonly ShownError[]): NonNullable<FormState> {
  unstable_rethrow(e); // sign-in redirects and other Next.js control flow pass through
  if (e instanceof Error && shown.some((c) => e instanceof c)) {
    const { fieldErrors } = e as Error & { fieldErrors?: Record<string, string> };
    return fieldErrors ? { error: e.message, fieldErrors } : { error: e.message };
  }
  console.error(e);
  return { error: 'Something went wrong. Please try again.' };
}

/**
 * Runs a form's work, then refreshes: `work` returns what to tell the person, or a state carrying an error (which
 * changed nothing, so nothing is refreshed). Anything it throws becomes the form's error.
 */
export async function saved(
  work: () => Promise<string | NonNullable<FormState>>,
  shown: readonly ShownError[],
  refresh: () => void = refreshAll,
): Promise<FormState> {
  try {
    const result = await work();
    if (typeof result === 'string') {
      refresh();
      return { ok: result };
    }
    if (!result.error) refresh();
    return result;
  } catch (e) {
    return formError(e, shown);
  }
}
