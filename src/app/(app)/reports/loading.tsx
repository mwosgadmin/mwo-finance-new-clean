import { SkeletonFilters, SkeletonHeader, SkeletonPage, SkeletonTable } from '@/components/skeleton';

export default function Loading() {
  return (
    <SkeletonPage title="the reports">
      <SkeletonHeader />
      <SkeletonFilters count={3} />
      <SkeletonTable rows={8} cols={6} />
    </SkeletonPage>
  );
}
