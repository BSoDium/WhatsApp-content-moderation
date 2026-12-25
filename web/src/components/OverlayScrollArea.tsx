import type { ReactNode, Ref } from 'react';
import { ScrollArea } from 'radix-ui';
import { ScrollBar } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

interface OverlayScrollAreaProps {
  viewportRef?: Ref<HTMLDivElement>;
  // Phones scroll the whole page instead, so the area grows with its contents there.
  desktopOnly?: boolean;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}

/**
 * A scroll area whose bar floats over the contents while the pointer is there,
 * like macOS's own. shadcn's `ScrollArea` doesn't expose its viewport, which the
 * list animation and the scroll fades need.
 */
export function OverlayScrollArea({ viewportRef, desktopOnly = false, className, contentClassName, children }: OverlayScrollAreaProps) {
  return (
    <ScrollArea.Root type="hover" className={cn('relative', className)}>
      <ScrollArea.Viewport
        ref={viewportRef}
        className={cn(
          'relative size-full scroll-pb-(--keyboard-height) outline-none [overflow-anchor:none] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
          // Radix lays the contents out as a table, which grows instead of letting long names truncate.
          '[&>div]:block! [&>div]:h-full',
          desktopOnly && 'max-lg:overflow-visible!',
        )}
      >
        <div className={cn('min-h-full', contentClassName)}>{children}</div>
      </ScrollArea.Viewport>
      <ScrollBar
        className={cn(
          'z-30 p-[3px] data-vertical:w-3 *:data-[slot=scroll-area-thumb]:bg-foreground/30 *:data-[slot=scroll-area-thumb]:transition-colors hover:*:data-[slot=scroll-area-thumb]:bg-foreground/50',
          'data-[state=hidden]:animate-out data-[state=hidden]:fade-out-0 data-[state=visible]:animate-in data-[state=visible]:fade-in-0',
          desktopOnly && 'max-lg:hidden',
        )}
      />
    </ScrollArea.Root>
  );
}
