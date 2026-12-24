import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useListReorder } from '@/lib/useListReorder';
import { drawnRange, layoutRows, sliceRows, type VirtualRow } from '@/lib/virtualRows';

interface VirtualListProps<Row extends VirtualRow> {
  rows: Row[];
  // Must return an `<li data-reorder-key={row.key}>` as tall as the row says.
  renderRow: (row: Row) => ReactNode;
  // What scrolls the list: itself, or an ancestor.
  scrollerRef: RefObject<HTMLElement | null>;
  // Covers the top of the scroller, if anything does.
  stickyRef?: RefObject<HTMLElement | null>;
  // A change of this value replaces the list's contents, which is not a reorder to animate.
  contentKey: string;
  label: string;
  busy: boolean;
  className?: string;
  // Shown before the rows: a placeholder while there are none.
  children?: ReactNode;
}

const FIRST_DRAWN_RANGE = drawnRange({ top: 0, bottom: 1000 });

function rootFontSize(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize);
}

/** A list that only puts the rows near the visible part in the page, so its cost doesn't grow with its length. Reorders are animated. */
export function VirtualList<Row extends VirtualRow>({ rows, renderRow, scrollerRef, stickyRef, contentKey, label, busy, className, children }: VirtualListProps<Row>) {
  const listRef = useRef<HTMLUListElement>(null);
  const [remPx] = useState(rootFontSize);
  const [range, setRange] = useState(FIRST_DRAWN_RANGE);
  // The row last focused stays in the page, or scrolling it away would drop the keyboard focus and close its menu.
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const positions = useMemo(() => layoutRows(rows, remPx), [rows, remPx]);
  const slices = useMemo(() => sliceRows(positions, range, pinnedKey), [positions, range, pinnedKey]);

  const drawn = useRef(range);
  const updateRange = useCallback(
    (commit: (apply: () => void) => void) => {
      const list = listRef.current;
      const scroller = scrollerRef.current;
      // Hidden behind another page, the list has no position; it comes back where it was.
      if (!list || !scroller || list.offsetParent === null) return;
      const top = scroller.getBoundingClientRect().top - list.getBoundingClientRect().top;
      const next = drawnRange({ top, bottom: top + scroller.clientHeight });
      if (next.top === drawn.current.top && next.bottom === drawn.current.bottom) return;
      drawn.current = next;
      commit(() => setRange(next));
    },
    [scrollerRef],
  );

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    // Synchronously, so that the new rows are in the same frame as the scroll that reveals them.
    const handleScroll = () => updateRange(flushSync);
    const observer = new ResizeObserver(() => updateRange((apply) => apply()));
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener('scroll', handleScroll);
      observer.disconnect();
    };
  }, [scrollerRef, updateRange]);

  useListReorder(listRef, { rows: positions, scrollerRef, stickyRef, contentKey });
  // After the reorder, which may have moved the scroll position to follow the rows being read.
  useLayoutEffect(() => updateRange((apply) => apply()), [positions, updateRange]);

  function handleFocus({ target, currentTarget }: FocusEvent<HTMLElement>): void {
    const row = target.closest<HTMLElement>('[data-reorder-key]');
    // A row's menu is drawn elsewhere in the page, but its focus events still arrive here.
    if (row && currentTarget.contains(row)) setPinnedKey(row.dataset.reorderKey!);
  }

  return (
    <ul ref={listRef} aria-label={label} aria-busy={busy} className={className} onFocus={handleFocus}>
      {children}
      {slices.map((slice, position) =>
        slice.kind === 'row' ? (
          renderRow(rows[slice.index])
        ) : (
          // Coloured like the rows, which is what shows if a fling outruns them. `transition-none`: index.css gives everything a 0.01 ms transition under reduced motion, and one frame at the old height moves the scroll position.
          <li key={`gap-${position === 0 ? 'top' : position === slices.length - 1 ? 'bottom' : 'middle'}`} role="presentation" aria-hidden="true" className="bg-group transition-none" style={{ height: slice.height }} />
        ),
      )}
    </ul>
  );
}
