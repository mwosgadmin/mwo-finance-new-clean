'use client';

import { useId, useState } from 'react';
import { FIELD } from './ledger';

export interface SearchOption {
  value: string;
  label: string;
}

/**
 * A dropdown you can type into (Labor Attaché, 3 Dec 2026): the category list runs to dozens of lines, and scrolling
 * for one each time was the slow part of entering a payment. Typing narrows the list to the labels that contain
 * every word typed, in any order; the arrow keys and Enter pick one, Escape puts back what was there.
 *
 * It submits like a `<select>`: a hidden input carries the chosen value under `name`. Clearing the box clears it.
 * Pass `value` and `onChange` to drive it from outside, otherwise it keeps its own choice from `defaultValue`.
 */
export function SearchSelect({
  id, name, options, value, defaultValue = '', onChange, placeholder = 'Type to search…', invalid, describedBy,
}: {
  id: string;
  name: string;
  options: readonly SearchOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const listId = useId();
  const [inner, setInner] = useState(defaultValue);
  // null while the box shows the chosen label; a string while the user is typing a search
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selected = value ?? inner;
  const label = options.find((o) => o.value === selected)?.label ?? '';
  const words = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length ? options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w))) : options;

  const choose = (v: string) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
    setQuery(null);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input type="hidden" name={name} value={selected} />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        className={FIELD}
        placeholder={placeholder}
        value={query ?? label}
        onFocus={(e) => { e.currentTarget.select(); setOpen(true); setActive(Math.max(0, shown.findIndex((o) => o.value === selected))); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        // an emptied box means "none"; anything else half-typed goes back to what was chosen
        onBlur={() => { if (query !== null && !query.trim()) choose(''); else { setQuery(null); setOpen(false); } }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) return setOpen(true);
            if (shown.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length);
          } else if (e.key === 'Enter') {
            // Enter picks from the list; it must not send a half-filled form
            if (open) e.preventDefault();
            if (open && shown[active]) choose(shown[active].value);
          } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            setQuery(null);
            setOpen(false);
          }
        }}
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-axis bg-surface py-1 text-sm shadow-lg">
          {shown.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === selected}
              // mousedown, not click: the box must not lose focus (and close the list) before the choice lands
              onMouseDown={(e) => { e.preventDefault(); choose(o.value); }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-2.5 py-1.5 ${i === active ? 'bg-brand-soft text-brand-ink' : ''} ${o.value === selected ? 'font-semibold' : ''}`}
            >
              {o.label}
            </li>
          ))}
          {!shown.length && <li className="px-2.5 py-1.5 text-muted">Nothing matches “{query}”.</li>}
        </ul>
      )}
    </div>
  );
}
