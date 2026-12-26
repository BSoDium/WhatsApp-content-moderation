import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const CHANGES = { added: { sign: '+', name: 'Added' }, removed: { sign: '−', name: 'Removed' } };

interface RuleLineProps {
  change: keyof typeof CHANGES;
  className?: string;
  children: ReactNode;
}

/** One changed line of a rule, with its sign in a column of its own. */
export function RuleLine({ change, className, children }: RuleLineProps) {
  const { sign, name } = CHANGES[change];
  return (
    <div className={cn('flex gap-2.5 px-3 py-1 font-mono text-sm leading-relaxed', className)}>
      <span className="shrink-0 text-muted-foreground select-none" aria-hidden="true">
        {sign}
      </span>
      <div className="min-w-0 flex-1 wrap-break-word">
        <span className="sr-only">{name}: </span>
        {children}
      </div>
    </div>
  );
}
