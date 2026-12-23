import { useCallback, useRef, type ReactNode } from 'react';
import { clamp01, useScrollLinkedStyle } from '@/lib/useScrollLinkedStyle';
import { useListReorder } from '@/lib/useListReorder';
import { ContactRowSkeletons } from './ContactRow';
import { OverlayScrollArea } from './OverlayScrollArea';

interface ContactColumnProps {
  title: string;
  count: number;
  // Shown in place of the rows when there are none.
  emptyText: string;
  loading: boolean;
  // Passed to `useListReorder`: a change means other contents, not a new order.
  contentKey: string;
  children: ReactNode;
}

const FADE_RANGE_PX = 32;

/** One section of the contact list as a column of its own: the heading stays put and the rows scroll under it. */
export function ContactColumn({ title, count, emptyText, loading, contentKey, children }: ContactColumnProps) {
  const rootRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  useListReorder(listRef, { scrollerRef: viewportRef, contentKey });
  const applyFade = useCallback((scroller: HTMLElement) => {
    rootRef.current?.style.setProperty('--fade', String(clamp01(scroller.scrollTop / FADE_RANGE_PX)));
  }, []);
  useScrollLinkedStyle(viewportRef, true, applyFade);

  return (
    <section ref={rootRef} aria-label={title} className="flex min-h-0 min-w-0 flex-col">
      <h2 className="flex flex-none items-baseline gap-2 px-4 pb-2 font-semibold">
        {title}
        {!loading && <span className="text-sm font-normal text-muted-foreground tabular-nums">{count}</span>}
      </h2>
      <div className="relative min-h-0 flex-1">
        <div aria-hidden="true" style={{ opacity: 'var(--fade, 0)' }} className="pointer-events-none absolute inset-x-0 top-0 z-20 h-8 bg-linear-to-b from-background to-transparent" />
        <OverlayScrollArea viewportRef={viewportRef} className="h-full">
          <ul ref={listRef} aria-label={title} aria-busy={loading} className="@container relative pb-[calc(2rem+var(--save-failure-room,0px))]">
            {loading && <ContactRowSkeletons />}
            {!loading && count === 0 && <li className="rounded-2xl bg-group px-4 py-6 text-center text-muted-foreground">{emptyText}</li>}
            {children}
          </ul>
        </OverlayScrollArea>
      </div>
    </section>
  );
}
