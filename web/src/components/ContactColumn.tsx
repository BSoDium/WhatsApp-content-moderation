import { useCallback, useRef, type ReactNode } from 'react';
import { clamp01, useScrollLinkedStyle } from '@/lib/useScrollLinkedStyle';
import { useContactListAnimation } from '@/lib/useContactListAnimation';
import { ContactRowSkeletons } from './ContactRow';

interface ContactColumnProps {
  title: string;
  count: number;
  // Shown in place of the rows when there are none.
  emptyText: string;
  loading: boolean;
  children: ReactNode;
}

const FADE_RANGE_PX = 32;

/** One section of the contact list as a column of its own: the heading stays put and the rows scroll under it. */
export function ContactColumn({ title, count, emptyText, loading, children }: ContactColumnProps) {
  const rootRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLUListElement | null>(null);
  const animationRef = useContactListAnimation(!loading);
  const setListRef = useCallback(
    (element: HTMLUListElement | null) => {
      scrollerRef.current = element;
      animationRef(element);
    },
    [animationRef],
  );
  const applyFade = useCallback((scroller: HTMLElement) => {
    rootRef.current?.style.setProperty('--fade', String(clamp01(scroller.scrollTop / FADE_RANGE_PX)));
  }, []);
  useScrollLinkedStyle(scrollerRef, true, applyFade);

  return (
    <section ref={rootRef} aria-label={title} className="flex min-h-0 min-w-0 flex-col">
      <h2 className="flex flex-none items-baseline gap-2 px-4 pb-2 font-semibold">
        {title}
        {!loading && <span className="text-sm font-normal text-muted-foreground tabular-nums">{count}</span>}
      </h2>
      <div className="relative min-h-0 flex-1">
        <div aria-hidden="true" style={{ opacity: 'var(--fade, 0)' }} className="pointer-events-none absolute inset-x-0 top-0 z-20 h-8 bg-linear-to-b from-background to-transparent" />
        <ul ref={setListRef} aria-label={title} aria-busy={loading} className="@container h-full overflow-y-auto pb-8">
          {loading && <ContactRowSkeletons />}
          {!loading && count === 0 && <li className="rounded-2xl bg-group px-4 py-6 text-center text-muted-foreground">{emptyText}</li>}
          {children}
        </ul>
      </div>
    </section>
  );
}
