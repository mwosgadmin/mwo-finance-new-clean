import { SkeletonCards, SkeletonHeader, SkeletonPage, SkeletonTable } from '@/components/skeleton';

export default function Loading() {
  return (
    <SkeletonPage title="Sub-account">
      <SkeletonHeader wide />
      <SkeletonCards count={4} />
      <SkeletonTable rows={10} cols={8} />
    </SkeletonPage>
  );
}
