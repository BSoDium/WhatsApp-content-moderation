import { useCallback, useRef, type ReactNode } from 'react';
import { OverlayScrollArea } from './OverlayScrollArea';
import { clamp01, useScrollLinkedStyle } from '@/lib/useScrollLinkedStyle';

interface PageProps {
  label: string;
  // Desktop pages scroll under the header; on phones the whole pane scrolls instead.
  isDesktop: boolean;
  children: ReactNode;
}

const FADE_RANGE_PX = 32;

export function Page({ label, isDesktop, children }: PageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const applyFade = useCallback((scroller: HTMLElement) => {
    rootRef.current?.style.setProperty('--fade', String(clamp01(scroller.scrollTop / FADE_RANGE_PX)));
  }, []);
  useScrollLinkedStyle(scrollerRef, isDesktop, applyFade);

  return (
    <div ref={rootRef} role="tabpanel" aria-label={label} className="relative px-4 lg:absolute lg:inset-y-0 lg:left-0 lg:w-[var(--page-width,100%)] lg:px-8">
      <div aria-hidden="true" style={{ opacity: 'var(--fade, 0)' }} className="pointer-events-none absolute inset-x-0 top-0 z-10 hidden h-8 bg-linear-to-b from-background to-transparent lg:block" />
      {/* The offset pairs leave room for focus rings, which the scroller would otherwise clip, without moving the contents: tiles shared with the Contacts page must land on the same pixel. */}
      <OverlayScrollArea desktopOnly viewportRef={scrollerRef} className="@container -mx-1 -mt-1 lg:-mr-4 lg:h-[calc(100%+0.25rem)]" contentClassName="flex flex-col gap-6 px-1 pt-1 pb-[calc(7rem+var(--safe-bottom)+var(--save-failure-room,0px))] lg:pr-4 lg:pb-[calc(2.5rem+var(--safe-bottom)+var(--save-failure-room,0px))]">
        {children}
      </OverlayScrollArea>
    </div>
  );
}
