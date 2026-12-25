import { Children, Fragment, type ReactNode } from 'react';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

interface RowGroupProps {
  title: string;
  // On a card already, so it brings none of its own.
  nested?: boolean;
  // One row each; empty ones are skipped.
  children: ReactNode;
}

/** Rows that belong together, on one card under their heading. */
export function RowGroup({ title, nested = false, children }: RowGroupProps) {
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className={cn('font-semibold', nested ? 'pb-1 text-sm text-muted-foreground' : 'px-4 pb-2')}>{title}</h2>
      <div className={cn(!nested && 'rounded-2xl bg-group px-4')}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <Separator />}
            {row}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
