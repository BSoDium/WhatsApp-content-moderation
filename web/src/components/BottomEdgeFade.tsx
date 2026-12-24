import { cn } from '@/lib/utils';

/**
 * Dissolves what scrolls towards the bottom of a phone's screen, so it doesn't
 * end in a hard cut at the solid system bar below. Gone as soon as there is a
 * bottom inset, because the page is then drawn behind that bar. Glass above looks
 * past it, or the tab bar would seem to fade too.
 */
export function BottomEdgeFade({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-glass-skip=""
      className={cn(
        'pointer-events-none inset-x-0 bottom-0 h-[max(0px,calc(2.5rem-var(--safe-bottom)*100))] bg-linear-to-t from-background/75 to-transparent lg:hidden',
        className,
      )}
    />
  );
}
