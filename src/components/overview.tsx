import Link from 'next/link';
import { FUND_SOURCE_LABEL, type CheckResult, type FundSource, type OverviewCard } from '@/lib/engine';
import { usd } from '@/lib/format';
import { setCardHiddenAction } from '@/app/(app)/card-actions';

const SOURCE_DOT: Record<FundSource, string> = { REGULAR: 'var(--series-1)', VF: 'var(--series-2)' };
/** Each fund's tint: lavender grey for the Regular Fund, celadon green for the VF Collection Fund. */
const SOURCE_CARD: Record<FundSource, string> = { REGULAR: 'bg-regular-tint', VF: 'bg-vf-tint' };
const SOURCE_CARD_LINE: Record<FundSource, string> = { REGULAR: 'border-regular-line hover:border-series-1/60', VF: 'border-vf-line hover:border-series-2/60' };

/** Regular Fund / VF Collection Fund tag: the dot carries the colour, the text stays in ink. */
export function SourceTag({ source, authorityType }: { source: FundSource; authorityType?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs text-ink-2">
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: SOURCE_DOT[source] }} />
      {FUND_SOURCE_LABEL[source]}
      {authorityType && <span className="text-muted">· {authorityType}</span>}
    </span>
  );
}

export function StatTile({ label, value, hint, source, children }: { label: string; value: number; hint?: string; source?: FundSource; children?: React.ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 ${source ? `${SOURCE_CARD[source]} ${SOURCE_CARD_LINE[source]}` : 'border-line bg-surface'}`}>
      <div className="flex items-center gap-1.5 text-xs text-ink-2">
        {source && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: SOURCE_DOT[source] }} />}
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold">{value < 0 ? '−' : ''}{usd(Math.abs(value))}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
      {children}
    </div>
  );
}

interface RowProps {
  label: string;
  value: number;
  currency?: string;
  /** "+" / "=" shown in a narrow column so the sum reads down the card */
  sign?: string;
  note?: string;
  sub?: boolean;
  strong?: boolean;
  alert?: boolean;
  divider?: boolean;
}

function Row({ label, value, currency = 'USD', sign, note, sub, strong, alert, divider }: RowProps) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-0.5 ${divider ? 'mt-1 border-t border-line pt-1.5' : ''} ${alert ? '-mx-1.5 rounded bg-critical-soft px-1.5 font-semibold text-critical' : ''}`}>
      <dt className={`flex items-baseline gap-1 text-xs ${alert ? 'text-critical' : 'text-ink-2'} ${sub ? 'pl-4' : ''}`}>
        {!sub && <span aria-hidden className="w-3 shrink-0 text-muted">{sign}</span>}
        {alert && <span aria-hidden className="text-critical">⚠</span>}
        <span>
          {label}
          {note && <span className="block text-[11px] text-muted">{note}</span>}
        </span>
      </dt>
      <dd className={`tabular whitespace-nowrap ${sub ? 'text-xs text-ink-2' : 'text-sm'} ${strong ? 'font-medium' : ''}`}>
        <span className="mr-1 text-[10px] text-muted">{currency}</span>{usd(value)}
      </dd>
    </div>
  );
}

/** Cash on hand in USD, then what it is held in: USD notes and local-currency notes. */
function CashRows({ card }: { card: OverviewCard }) {
  const c = card.cash;
  return (
    <>
      <Row label="Cash on hand" value={card.cashOnHand} note={c ? undefined : 'USD equivalent'} />
      {c && c.usd !== 0 && <Row sub label="in USD" value={c.usd} />}
      {c && (c.local !== 0 || c.localUsd !== 0) && <Row sub label={`in ${card.currency} (≈ USD ${usd(c.localUsd)})`} value={c.local} currency={card.currency} />}
    </>
  );
}

/** Hide (or show again) one card on this user's Overview. */
function CardVisibilityButton({ card, to, className = '' }: { card: OverviewCard; to: 'hide' | 'show'; className?: string }) {
  return (
    <form action={setCardHiddenAction} className={className}>
      <input type="hidden" name="fund" value={card.fund} />
      <input type="hidden" name="source" value={card.source} />
      <input type="hidden" name="hidden" value={to === 'hide' ? '1' : '0'} />
      <button
        type="submit"
        aria-label={`${to === 'hide' ? 'Hide' : 'Show'} ${card.name}, ${FUND_SOURCE_LABEL[card.source]}`}
        className="rounded border border-line bg-surface px-1.5 py-0.5 text-[11px] text-ink-2 hover:border-axis hover:text-ink"
      >
        {to === 'hide' ? 'Hide' : 'Show'}
      </button>
    </form>
  );
}

export function FundCard({ card, hideable }: { card: OverviewCard; hideable?: boolean }) {
  return (
    <div className="relative">
      <FundCardBody card={card} />
      {hideable && <CardVisibilityButton card={card} to="hide" className="absolute top-3 right-3" />}
    </div>
  );
}

function FundCardBody({ card }: { card: OverviewCard }) {
  const floored = card.cashOnHand + card.notWithdrawn < 0;
  return (
    <Link
      href={`/accounts/${encodeURIComponent(card.fund)}?source=${card.source}`}
      className={`block h-full rounded-xl border p-4 transition hover:-translate-y-px hover:shadow-md ${SOURCE_CARD[card.source]} ${card.overdrawn > 0 ? 'border-critical/60 hover:border-critical' : SOURCE_CARD_LINE[card.source]}`}
    >
      <div className="flex items-start justify-between gap-2 pr-12">
        <div className="text-sm font-medium">{card.name}</div>
      </div>
      {/* money held without an ADA or ADL (maintaining balance, interest, absorbed charges) is labelled "Others" */}
      <div className="mt-1.5"><SourceTag source={card.source} authorityType={card.authorityType ?? 'Others'} /></div>
      <div className="mt-3 text-xs text-ink-2">All-in balance</div>
      <div className="text-xl font-semibold">{card.allInBalance < 0 ? '−' : ''}{usd(Math.abs(card.allInBalance))}</div>
      {(card.authorityType || card.cashOnHand !== 0) && (
        <dl className="mt-3 border-t border-line pt-2">
          <CashRows card={card} />
          {card.authorityType && (
            <>
              <Row sign="+" label="Not yet withdrawn" value={card.notWithdrawn} />
              <Row
                sign="="
                label="Available for utilization"
                value={card.availableForUtilization}
                note={floored ? 'below zero, shown as 0' : undefined}
                strong
                divider
              />
              {card.overdrawn > 0 && <Row label="Overdrawn" value={card.overdrawn} alert divider />}
              <Row label="Total authority / advance" value={card.totalAuthority} divider={card.overdrawn <= 0} />
            </>
          )}
        </dl>
      )}
    </Link>
  );
}

export function CardGrid({ cards, hideable }: { cards: OverviewCard[]; hideable?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => <FundCard key={`${c.fund}-${c.source}`} card={c} hideable={hideable} />)}
    </div>
  );
}

/** The cards this user has hidden, folded away, each with a Show button. */
export function HiddenCards({ cards }: { cards: OverviewCard[] }) {
  if (!cards.length) return null;
  return (
    <details className="rounded-lg border border-line bg-surface">
      <summary className="cursor-pointer px-4 py-2.5 text-sm text-ink-2">
        Hidden cards · {cards.length}
      </summary>
      <ul className="divide-y divide-line border-t border-line">
        {cards.map((c) => (
          <li key={`${c.fund}-${c.source}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-2">
            <div className="min-w-0">
              <div className="text-sm">{c.name}</div>
              <div className="mt-0.5"><SourceTag source={c.source} authorityType={c.authorityType ?? 'Others'} /></div>
            </div>
            <div className="flex items-center gap-3">
              <span className="tabular whitespace-nowrap text-sm text-ink-2">
                <span className="mr-1 text-[10px] text-muted">USD</span>{usd(c.allInBalance)}
              </span>
              <CardVisibilityButton card={c} to="show" />
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** A check item opens the Ledgers rows behind it: an entry, an ADA/ADL, a statement line, or a sub-account's account. */
function CheckLabel({ label }: { label: string }) {
  const link = (href: string) => <Link href={href} className="underline hover:text-ink">{label}</Link>;
  const entry = label.match(/^(L-\d{6}-\d{4}|OB-\d+)$/)?.[1];
  if (entry) return link(`/ledgers/${encodeURIComponent(entry)}`);
  const authority = label.match(/\b(AD[AL]-[A-Z0-9]+(?:-[A-Z0-9]+)*)/)?.[1];
  if (authority) return link(`/ledgers?authority=${encodeURIComponent(authority)}`);
  // statement line ids are the account without dashes, then yyyy-mm-nnn
  const line = label.match(/^[A-Z0-9]+-(\d{4}-\d{2})-\d{3}$/);
  if (line) return link(`/ledgers/statements?month=${line[1]}`);
  // C1: "<bank account> <yyyy-mm>"
  const bankMonth = label.match(/^([A-Z][A-Z0-9-]+) \d{4}-\d{2}$/);
  if (bankMonth) return link(`/ledgers?account=${encodeURIComponent(bankMonth[1])}`);
  // C3: "<sub-account> cash" / "<sub-account> Regular Fund"
  const fund = label.match(/^([A-Z][A-Z0-9-]+) (cash|Regular Fund)$/);
  if (fund) return link(`/ledgers?fund=${encodeURIComponent(fund[1])}`);
  return <>{label}</>;
}

const STATUS: Record<CheckResult['status'], { icon: string; className: string; label: string }> = {
  PASS: { icon: '✓', className: 'text-good', label: 'Pass' },
  FAIL: { icon: '⚠', className: 'text-critical', label: 'Needs attention' },
  INFO: { icon: '●', className: 'text-muted', label: 'For review' },
};

export function ChecksPanel({ checks }: { checks: CheckResult[] }) {
  return (
    <div className="divide-y divide-line rounded-lg border border-line bg-surface">
      {checks.map((c) => {
        const s = STATUS[c.status];
        return (
          <details key={c.id} className="group px-4 py-2.5" open={c.status === 'FAIL'}>
            <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
              <span aria-hidden className={`w-4 text-center ${s.className}`}>{s.icon}</span>
              <span className="w-10 text-xs text-muted">{c.id}</span>
              <span className="flex-1">{c.name}</span>
              <span className="text-xs text-ink-2">{s.label}{c.items.length ? ` · ${c.items.length}` : ''}</span>
            </summary>
            {c.items.length > 0 && (
              <ul className="mt-2 space-y-1 pl-17 text-xs text-ink-2">
                {c.items.slice(0, 12).map((i, k) => (
                  <li key={k} className="flex justify-between gap-4">
                    <span><CheckLabel label={i.label} />{i.note ? ` — ${i.note}` : ''}</span>
                    {i.difference !== undefined ? <span className="tabular">difference {usd(i.difference)}</span> : i.actual !== undefined ? <span className="tabular">{usd(i.actual)}</span> : null}
                  </li>
                ))}
                {c.items.length > 12 && <li className="text-muted">and {c.items.length - 12} more</li>}
              </ul>
            )}
          </details>
        );
      })}
    </div>
  );
}

/**
 * Who holds the cash, under the Cash on hand figure: the sub-accounts with local-currency notes,
 * each with its USD equivalent, then those with USD. A sub-account with no cash is left out; one whose cash has
 * gone negative — spending ahead of the withdrawal — is shown in red, because the lines add up to the figure above.
 */
export function CashHolders({ holders, currency }: { holders: { fund: string; name: string; local: number; localUsd: number; usd: number }[]; currency: string }) {
  const local = holders.filter((h) => h.local !== 0);
  const inUsd = holders.filter((h) => h.usd !== 0).sort((a, b) => b.usd - a.usd);
  if (!local.length && !inUsd.length) return null;
  const amount = (v: number) => <span className={`tabular whitespace-nowrap ${v < 0 ? 'text-critical' : ''}`}>{v < 0 ? '−' : ''}{usd(Math.abs(v))}</span>;
  const head = 'pt-1 text-[10.5px] tracking-wide text-muted uppercase';
  return (
    <div className="mt-2 space-y-0.5 border-t border-line pt-2 text-xs">
      {local.length > 0 && <div className={head}>In {currency}</div>}
      {local.map((h) => (
        <div key={h.fund} className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-ink-2">{h.name}</span>
          <span>{amount(h.local)} <span className="text-muted">≈ USD {amount(h.localUsd)}</span></span>
        </div>
      ))}
      {inUsd.length > 0 && <div className={head}>In USD</div>}
      {inUsd.map((h) => (
        <div key={h.fund} className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-ink-2">{h.name}</span>
          {amount(h.usd)}
        </div>
      ))}
    </div>
  );
}
