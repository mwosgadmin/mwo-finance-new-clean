'use server';

import { revalidatePath } from 'next/cache';
import { ROLE_LABEL } from '@/lib/dal/session';
import { addUser, changeAccess, UserError } from '@/lib/dal/users';
import { saved, type FormState } from '@/lib/form-action';

export type { FormState };

const SHOWN = [UserError];
const refreshUsers = () => revalidatePath('/settings/users');

export async function addUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return saved(async () => {
    const user = await addUser({ name: formData.get('name'), email: formData.get('email'), role: formData.get('role') });
    return `${user.name} (${user.email}) can now sign in as ${ROLE_LABEL[user.role]}.`;
  }, SHOWN, refreshUsers);
}

export async function changeAccessAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return saved(async () => {
    const intent = String(formData.get('intent'));
    const email = formData.get('email');
    if (intent === 'role') await changeAccess(email, { role: formData.get('role') });
    else if (intent === 'deactivate') await changeAccess(email, { active: false });
    else if (intent === 'reactivate') await changeAccess(email, { active: true });
    else return { error: 'Unknown change.' };
    return 'Saved.';
  }, SHOWN, refreshUsers);
}
