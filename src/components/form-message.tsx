/** A save result: ✓ message or ⚠ error, announced to screen readers. */
export function FormMessage({ state }: { state?: { ok?: string; error?: string } }) {
  if (!state || (!state.ok && !state.error)) return null;
  return state.error
    ? <p role="alert" className="flex gap-1.5 text-sm"><span aria-hidden className="text-critical">⚠</span>{state.error}</p>
    : <p role="status" className="flex gap-1.5 text-sm"><span aria-hidden className="text-good">✓</span>{state.ok}</p>;
}

/** Label, control, and the field's hint or error underneath. */
export function Field({ label, name, error, hint, className = '', children }: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={name} className="block text-xs text-ink-2">{label}</label>
      {children}
      {error
        ? <p id={`${name}-error`} className="mt-1 flex gap-1 text-xs"><span aria-hidden className="text-critical">⚠</span>{error}</p>
        : hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

export const BUTTON = 'rounded-md border border-axis bg-surface px-3 py-1.5 text-sm font-medium hover:border-ink-2 disabled:opacity-50';
/** The only green button: posting to the books stands out. */
export const APPROVE = 'rounded-md bg-good px-3 py-1.5 text-sm font-semibold text-on-good shadow-sm hover:opacity-90 disabled:opacity-50';
export const PRIMARY = 'rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90 disabled:opacity-50';
