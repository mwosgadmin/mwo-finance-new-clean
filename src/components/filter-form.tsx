'use client';

import Form from 'next/form';

/**
 * The filter bar of a list page. Choosing from a dropdown applies it at once (Labor Attaché, 3 Dec 2026); the
 * search box still waits for Enter or Apply, so the list does not reload on every keystroke. `next/form` turns the
 * submission into a client-side navigation, so the sidebar and the page shell stay put while the list reloads.
 */
export function FilterForm({ action, className, children }: { action: string; className?: string; children: React.ReactNode }) {
  return (
    <Form
      action={action}
      role="search"
      className={className}
      onChange={(e) => { if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit(); }}
    >
      {children}
    </Form>
  );
}
