'use client';

import { useState } from 'react';
import { compactUsd, monthLong, monthShort, niceScale, usd } from '@/lib/format';

type Series = 'series-1' | 'series-2';

/** Columns per month: ≤24px thick, 4px rounded top, square at the baseline, hover tooltip per column, table view. */
export function BarChart({ title, subtitle, months, values, series }: {
  title: string;
  subtitle?: string;
  months: string[];
  values: number[];
  series: Series;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 220, L = 48, R = 12, T = 22, B = 26;
  const pw = W - L - R, ph = H - T - B;
  const { min, max, ticks } = niceScale(values.length ? values : [0]);
  const y = (v: number) => T + ph - ((v - min) / (max - min || 1)) * ph;
  const band = values.length ? pw / values.length : pw;
  const barW = Math.min(24, Math.max(4, band - 8));
  const cx = (i: number) => L + band * (i + 0.5);

  const column = (i: number, v: number) => {
    const x0 = cx(i) - barW / 2, x1 = cx(i) + barW / 2, base = y(0), top = y(v);
    const r = Math.min(4, Math.abs(base - top), barW / 2);
    if (v >= 0) return `M${x0},${base} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top + r} V${base} Z`;
    return `M${x0},${base} V${top - r} Q${x0},${top} ${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top - r} V${base} Z`;
  };

  return (
    <figure className="rounded-lg border border-line bg-surface p-4">
      <figcaption className="mb-2">
        <div className="text-sm font-medium">{title}</div>
        {subtitle && <div className="text-xs text-muted">{subtitle}</div>}
      </figcaption>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'} strokeWidth={1} />
              <text x={L - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--muted)" className="tabular">{compactUsd(t)}</text>
            </g>
          ))}
          {values.map((v, i) => (
            <g key={months[i]}>
              <path d={column(i, v)} fill={`var(--${series})`} opacity={hover === null || hover === i ? 1 : 0.45} />
              <text x={cx(i)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--muted)">{monthShort(months[i])}</text>
              <rect x={L + band * i} y={T} width={band} height={ph} fill="transparent" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
            </g>
          ))}
        </svg>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-line bg-surface px-2 py-1 text-xs shadow-sm"
            style={{ left: `${(cx(hover) / W) * 100}%` }}
          >
            <div className="text-muted">{monthLong(months[hover])}</div>
            <div className="flex items-center gap-1.5 font-medium tabular">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: `var(--${series})` }} />
              USD {usd(values[hover])}
            </div>
          </div>
        )}
      </div>
      <TableView months={months} values={values} />
    </figure>
  );
}

function TableView({ months, values }: { months: string[]; values: number[] }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-ink-2">Show as table</summary>
      <table className="mt-2 w-full">
        <tbody>
          {months.map((m, i) => (
            <tr key={m} className="border-t border-line">
              <td className="py-1 text-ink-2">{monthLong(m)}</td>
              <td className="py-1 text-right tabular">{usd(values[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
