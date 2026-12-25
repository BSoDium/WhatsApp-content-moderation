import { Children, Fragment, type ReactNode } from 'react';
import { Separator } from '@/components/ui/separator';

/** One row per child, with lines in between; empty ones are skipped. */
export function Rows({ children }: { children: ReactNode }) {
  return Children.toArray(children).map((row, i) => (
    <Fragment key={i}>
      {i > 0 && <Separator />}
      {row}
    </Fragment>
  ));
}

interface RowGroupProps {
  title: string;
  children: ReactNode;
}

/** Rows that belong together, on one card under their heading. */
export function RowGroup({ title, children }: RowGroupProps) {
  if (Children.toArray(children).length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="px-4 pb-2 font-semibold">{title}</h2>
      <div className="rounded-2xl bg-group px-4">
        <Rows>{children}</Rows>
      </div>
    </section>
  );
}
