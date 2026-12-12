import type { SearchParams } from '@/components/ledger';
import { TrackerPage } from '../tracker-page';

/**
 * A sub-account's tracker: its cash, what is left to withdraw, and every receipt and payment, on the sub-account's
 * own authorities. Every sub-account set up in Settings has one, except the built-in ones.
 */
export default async function SubAccountPage({ params, searchParams }: { params: Promise<{ fund: string }>; searchParams: SearchParams }) {
  const { fund } = await params;
  return <TrackerPage fund={decodeURIComponent(fund)} searchParams={searchParams} />;
}
