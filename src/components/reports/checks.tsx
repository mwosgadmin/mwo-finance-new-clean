import type { ReportCheck } from '@/lib/engine';

/** A report's own math checks, shown above it on screen and never printed. */
export function ReportChecks({ checks }: { checks: ReportCheck[] }) {
  return (
    <ul className="space-y-1 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm print:hidden">
      {checks.map((c) => (
        <li key={c.label} className="flex gap-2">
          <span aria-hidden className={c.ok ? 'text-good' : 'text-critical'}>{c.ok ? '✓' : '⚠'}</span>
          <span>{c.label}{c.detail && <span className="text-ink-2"> — {c.detail}</span>}</span>
        </li>
      ))}
    </ul>
  );
}
