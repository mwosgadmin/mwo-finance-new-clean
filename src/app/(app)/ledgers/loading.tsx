import { SkeletonFilters, SkeletonHeader, SkeletonPage, SkeletonTable } from '@/components/skeleton';

export default function Loading() {
  return (
    <SkeletonPage title="the ledgers">
      <SkeletonHeader />
      <SkeletonFilters count={5} />
      <SkeletonTable rows={12} cols={7} />
    </SkeletonPage>
  );
}
