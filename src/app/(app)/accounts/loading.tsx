import { SkeletonCards, SkeletonHeader, SkeletonPage, SkeletonTable } from '@/components/skeleton';

export default function Loading() {
  return (
    <SkeletonPage title="the accounts">
      <SkeletonHeader />
      <SkeletonCards count={2} />
      <SkeletonTable rows={8} cols={5} />
    </SkeletonPage>
  );
}
