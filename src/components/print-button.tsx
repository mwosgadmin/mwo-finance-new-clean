'use client';

import { BUTTON } from '@/components/form-message';

/** Print / save as PDF: the browser's print dialog, which prints the paper and leaves out the app around it. */
export function PrintButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className ? `${BUTTON} ${className}` : BUTTON}>
      Print / save as PDF
    </button>
  );
}
