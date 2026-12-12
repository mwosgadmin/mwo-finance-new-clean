'use client';

import { useState, type PointerEvent } from 'react';
import { compactUsd, monthLong, monthShort, niceScale, usd } from '@/lib/format';

type Series = 'series-1' | 'series-2';

/**
 * One series over months (a single series needs no legend; the title names it). 2px line, end dot with a surface
 * ring, hairline grid, crosshair + tooltip on hover, and a table view.
 */
export function LineChart({ title, subtitle, months, values, series }: {
  title: string;
  subtitle?: string;
  months: string[];
  values: number[];
  series: Series;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 220, L = 48, R = 24, T = 22, B = 26;
  const pw = W - L - R, ph = H - T - B;

  if (!values.length) return <Frame title={title} subtitle={subtitle}><p className="text-sm text-muted">No months to show yet.</p></Frame>;

  const { min, max, ticks } = niceScale(values);
  const x = (i: number) => L + (values.length === 1 ? pw / 2 : (i * pw) / (values.length - 1));
  const y = (v: number) => T + ph - ((v - min) / (max - min || 1)) * ph;
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = values.length - 1;
  const focus = hover ?? last;

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * last);
    setHover(Math.max(0, Math.min(last, i)));
  };

  return (
    <Frame title={title} subtitle={subtitle}>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${title}: ${usd(values[last])} at ${monthLong(months[last])}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
              <text x={L - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--muted)" className="tabular">{compactUsd(t)}</text>
            </g>
          ))}
          {months.map((m, i) => (
            <text key={m} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--muted)">{monthShort(m)}</text>
          ))}
          <path d={path} fill="none" stroke={`var(--${series})`} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ph} stroke="var(--axis)" strokeWidth={1} />}
          <circle cx={x(focus)} cy={y(values[focus])} r={4} fill={`var(--${series})`} stroke="var(--surface)" strokeWidth={2} pointerEvents="none" />
          {hover === null && (
            <text x={x(last)} y={y(values[last]) - 10} textAnchor="end" fontSize={11} fill="var(--ink-2)" className="tabular">{compactUsd(values[last])}</text>
          )}
          <rect x={L} y={T} width={pw} height={ph} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-line bg-surface px-2 py-1 text-xs shadow-sm"
            style={{ left: `${(x(hover) / W) * 100}%` }}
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
    </Frame>
  );
}

function Frame({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <figure className="rounded-lg border border-line bg-surface p-4">
      <figcaption className="mb-2">
        <div className="text-sm font-medium">{title}</div>
        {subtitle && <div className="text-xs text-muted">{subtitle}</div>}
      </figcaption>
      {children}
    </figure>
  );
}

export function TableView({ months, values }: { months: string[]; values: number[] }) {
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
