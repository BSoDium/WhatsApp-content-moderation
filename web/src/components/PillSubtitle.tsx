import type { ReactNode } from 'react';
import { TITLE_BAR_MORPH } from '@/lib/paneMotion';
import { cn } from '@/lib/utils';

interface PillSubtitleProps {
  collapsed: boolean;
  className?: string;
  children: ReactNode;
}

/** The second line of the profile pill. It folds away rather than unmounting, so the pill can shrink around it into the title bar. */
export function PillSubtitle({ collapsed, className, children }: PillSubtitleProps) {
  return (
    <span aria-hidden={collapsed} className={cn('block max-w-full truncate text-xs font-normal in-data-title-bar-switching:text-clip [interpolate-size:allow-keywords]', TITLE_BAR_MORPH, collapsed ? 'h-0 w-0 opacity-0' : 'h-[1.25em] w-max', className)}>
      {children}
    </span>
  );
}
