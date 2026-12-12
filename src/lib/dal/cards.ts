import 'server-only';
import { cache } from 'react';
import { z } from 'zod';
import { getDb } from '@/lib/db/client';
import { listHiddenCards, setHiddenCard } from '@/lib/db/hiddenCards';
import { requireNonAuditor } from './session';

export { cardKey } from '@/lib/db/hiddenCards';

/** "fund:source" keys of the cards the signed-in user has hidden on the Overview. */
export const getHiddenCardKeys = cache(async (): Promise<Set<string>> => {
  const user = await requireNonAuditor();
  return new Set(await listHiddenCards(await getDb(), user.email));
});

const CardInput = z.object({
  fund: z.string().trim().min(1).max(64),
  source: z.enum(['REGULAR', 'VF']),
  hidden: z.boolean(),
});

/** Hides or shows one card for the signed-in user only. */
export async function setCardHidden(input: { fund: unknown; source: unknown; hidden: boolean }): Promise<void> {
  const user = await requireNonAuditor();
  const v = CardInput.parse(input);
  await setHiddenCard(await getDb(), user.email, v.fund, v.source, v.hidden);
}
