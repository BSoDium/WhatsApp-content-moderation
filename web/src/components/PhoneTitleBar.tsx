import type { Ref } from 'react';

interface PhoneTitleBarProps {
  title: string;
  // Gets `--title`, from 0 while the page's large title is in view to 1 once it has scrolled away.
  ref?: Ref<HTMLDivElement>;
}

// Must match `h-11` below and `top-11` on what sticks under the bar.
export const PHONE_TITLE_BAR_PX = 44;

/** The small title that takes over at the top of the screen when the large one scrolls away, as in Apple's own iPhone apps. */
export function PhoneTitleBar({ title, ref }: PhoneTitleBarProps) {
  return (
    // No height of its own, so it lies over the page instead of pushing it down. Hidden from screen readers, which have the page's heading.
    <div ref={ref} aria-hidden="true" className="pointer-events-none sticky top-0 z-20 h-0 flex-none">
      <div style={{ opacity: 'var(--title, 0)' }} className="absolute inset-x-0 top-0">
        <div className="flex h-11 items-center justify-center bg-background px-16">
          <span className="truncate text-[1.0625rem] font-semibold tracking-tight">{title}</span>
        </div>
        <div className="h-6 bg-linear-to-b from-background to-transparent" />
      </div>
    </div>
  );
}
