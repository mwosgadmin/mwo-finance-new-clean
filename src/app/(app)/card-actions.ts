'use server';

import { revalidatePath } from 'next/cache';
import { setCardHidden } from '@/lib/dal/cards';

export async function setCardHiddenAction(formData: FormData): Promise<void> {
  await setCardHidden({ fund: formData.get('fund'), source: formData.get('source'), hidden: formData.get('hidden') === '1' });
  revalidatePath('/');
}
