import { SkeletonCards, SkeletonHeader, SkeletonPage, SkeletonTable } from '@/components/skeleton';

export default function Loading() {
  return (
    <SkeletonPage title="the overview">
      <SkeletonHeader wide />
      <SkeletonCards count={3} />
      <SkeletonCards count={6} />
      <SkeletonTable rows={4} cols={4} />
    </SkeletonPage>
  );
}
