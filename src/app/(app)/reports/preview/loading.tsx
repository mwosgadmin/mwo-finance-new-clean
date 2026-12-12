import { SkeletonPage, SkeletonPaper } from '@/components/skeleton';

export default function Loading() {
  return (
    <SkeletonPage title="the report">
      <SkeletonPaper />
    </SkeletonPage>
  );
}
