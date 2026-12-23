import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** A small grey capsule for an action inside a notice, a card or a row. Its touch area reaches past its edge. */
export function PillButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn('relative rounded-full bg-foreground/8 px-3 font-semibold text-foreground after:absolute after:-inset-2 hover:bg-foreground/12 aria-expanded:bg-foreground/12 dark:hover:bg-foreground/12', className)}
      {...props}
    />
  );
}
