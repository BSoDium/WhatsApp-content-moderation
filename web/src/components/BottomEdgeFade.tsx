import { cn } from '@/lib/utils';

/**
 * Dissolves what scrolls towards the bottom of a phone's screen, so it doesn't
 * end in a hard cut at the solid system bar below. Gone as soon as there is a
 * bottom inset, because the page is then drawn behind that bar.
 */
export function BottomEdgeFade({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none inset-x-0 bottom-0 h-[max(0px,calc(4.5rem-var(--safe-bottom)*100))] bg-linear-to-t from-background via-background/65 via-40% to-transparent lg:hidden',
        className,
      )}
    />
  );
}
