import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Icons take the stem width of the semibold label: lucide's own stroke is under 1.2px at this size and fades beside it.
const ICON_STROKE = '[&_svg]:stroke-[2.8]';

/** A small grey capsule for an action inside a notice, a card or a row. Its touch area reaches past its edge. */
export function PillButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(ICON_STROKE, 'relative rounded-full bg-foreground/8 px-3 font-semibold text-foreground after:absolute after:-inset-2 hover:bg-foreground/12 aria-expanded:bg-foreground/12 dark:hover:bg-foreground/12', className)}
      {...props}
    />
  );
}
