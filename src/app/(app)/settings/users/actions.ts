'use server';

import { revalidatePath } from 'next/cache';
import { ROLE_LABEL } from '@/lib/dal/session';
import { addUser, changeAccess, UserError } from '@/lib/dal/users';

export type FormState = { ok?: string; error?: string } | undefined;

const message = (e: unknown) => (e instanceof UserError ? e.message : 'Something went wrong. Please try again.');

export async function addUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const user = await addUser({ name: formData.get('name'), email: formData.get('email'), role: formData.get('role') });
    revalidatePath('/settings/users');
    return { ok: `${user.name} (${user.email}) can now sign in as ${ROLE_LABEL[user.role]}.` };
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    return { error: message(e) };
  }
}

export async function changeAccessAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const intent = String(formData.get('intent'));
    const email = formData.get('email');
    if (intent === 'role') await changeAccess(email, { role: formData.get('role') });
    else if (intent === 'deactivate') await changeAccess(email, { active: false });
    else if (intent === 'reactivate') await changeAccess(email, { active: true });
    else return { error: 'Unknown change.' };
    revalidatePath('/settings/users');
    return { ok: 'Saved.' };
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    return { error: message(e) };
  }
}
