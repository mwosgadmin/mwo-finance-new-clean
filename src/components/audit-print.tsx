'use client';

import { BUTTON } from '@/components/form-message';

/**
 * Print / save as PDF for the Audit view. Deliberately its own button rather than the reports one: that module
 * carries the report server actions, and the Audit view should not pull them in.
 */
export function AuditPrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={`${BUTTON} print:hidden`}>
      Print / save as PDF
    </button>
  );
}
