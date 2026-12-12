/**
 * Loading skeletons: the shape of the page that is coming, so a slow query reads as "nearly there" rather than a
 * blank screen. Kept quiet — one soft pulse, no spinners — and marked aria-hidden, with a single polite message
 * for anyone on a screen reader.
 */
export function Shimmer({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded bg-sunken ${className}`} />;
}

export function SkeletonPage({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <span className="sr-only" role="status">Loading{title ? ` ${title}` : ''}…</span>
      {children}
    </div>
  );
}

/** A page heading and its one-line description. */
export function SkeletonHeader({ wide }: { wide?: boolean }) {
  return (
    <div className="space-y-2">
      <Shimmer className={`h-6 ${wide ? 'w-72' : 'w-48'}`} />
      <Shimmer className="h-3.5 w-64" />
    </div>
  );
}

/** The summary cards along the top of the dashboard and the trackers. */
export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3 rounded-lg border border-line bg-surface p-4">
          <Shimmer className="h-3 w-28" />
          <Shimmer className="h-7 w-36" />
          <Shimmer className="h-3 w-44" />
        </div>
      ))}
    </div>
  );
}

/** A table: a header band then rows of cells. */
export function SkeletonTable({ rows = 8, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex gap-4 border-b border-line px-3 py-2.5">
        {Array.from({ length: cols }, (_, i) => <Shimmer key={i} className="h-3 flex-1" />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className={`flex items-center gap-4 border-b border-line/70 px-3 py-3 last:border-0 ${r % 2 ? 'bg-sunken/40' : ''}`}>
          {Array.from({ length: cols }, (_, c) => <Shimmer key={c} className={`h-3.5 flex-1 ${c === 0 ? 'max-w-24' : ''}`} />)}
        </div>
      ))}
    </div>
  );
}

/** The filter bar above the ledger and report lists. */
export function SkeletonFilters({ count = 4 }: { count?: number }) {
  return (
    <div className="flex flex-wrap gap-3 rounded-lg border border-line bg-surface p-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="min-w-40 flex-1 space-y-1.5">
          <Shimmer className="h-3 w-20" />
          <Shimmer className="h-9 w-full" />
        </div>
      ))}
    </div>
  );
}

/** A printed report: the sheet of paper with its heading and table. */
export function SkeletonPaper() {
  return (
    <div className="space-y-4 rounded-sm border border-line bg-surface p-6">
      <div className="flex flex-col items-center gap-2">
        <Shimmer className="h-4 w-80" />
        <Shimmer className="h-3 w-52" />
      </div>
      <SkeletonTable rows={10} cols={8} />
    </div>
  );
}
