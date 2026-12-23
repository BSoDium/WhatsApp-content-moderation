import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { PillButton } from './PillButton';

/** A contact row's button. Every one has the same width, so they line up from row to row whatever they say. */
export function RowAction({ className, onClick, ...props }: ComponentProps<typeof PillButton>) {
  return (
    <PillButton
      // A disabled button would let the second half of a double click through to the row, which opens the contact.
      className={cn('w-19 px-0 disabled:pointer-events-auto', className)}
      onClick={(event) => {
        // The row underneath opens the contact.
        event.stopPropagation();
        onClick?.(event);
      }}
      {...props}
    />
  );
}
