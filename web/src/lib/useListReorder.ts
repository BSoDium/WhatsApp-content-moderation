import { useLayoutEffect, useRef, type RefObject } from 'react';
import { planReorder, type RowPosition } from './listReorder';

const DURATION_MS = 320;
const EASING = 'cubic-bezier(0.2, 0, 0, 1)';

interface ListReorderOptions {
  // Where every row is, whether or not it is in the page. A new array is what triggers a look for moves.
  rows: RowPosition[];
  // What scrolls the list: itself, or an ancestor.
  scrollerRef: RefObject<HTMLElement | null>;
  // Covers the top of the scroller, if anything does.
  stickyRef?: RefObject<HTMLElement | null>;
  // A change of this value replaces the list's contents, which is not a reorder to animate.
  contentKey: string;
}

function play(running: Map<string, Animation>, key: string, element: HTMLElement, keyframes: Keyframe[]) {
  running.get(key)?.cancel();
  const animation = element.animate(keyframes, { duration: DURATION_MS, easing: EASING });
  running.set(key, animation);
  animation.onfinish = () => running.delete(key);
}

/**
 * Animates the `[data-reorder-key]` children of a list when their order changes,
 * and keeps the rows being read in place. Positions are relative to the list, so
 * scrolling or resizing between two changes can't make them stale. The scroller
 * needs `overflow-anchor: none`, or the browser follows a row that moved away.
 */
export function useListReorder(listRef: RefObject<HTMLElement | null>, { rows, scrollerRef, stickyRef, contentKey }: ListReorderOptions) {
  const previous = useRef<{ contentKey: string; rows: RowPosition[] } | null>(null);
  const running = useRef(new Map<string, Animation>());

  useLayoutEffect(() => {
    const list = listRef.current;
    const scroller = scrollerRef.current;
    if (!list || !scroller) return;
    // Hidden behind another page: there is nothing to measure or to animate.
    if (list.offsetParent === null) {
      previous.current = null;
      return;
    }

    const before = previous.current;
    previous.current = { contentKey, rows };
    if (!before || before.contentKey !== contentKey || before.rows.length === 0) return;
    if (before.rows.length === rows.length && before.rows.every((row, i) => row.key === rows[i].key)) return;

    const listTop = list.getBoundingClientRect().top - list.scrollTop;
    const scrollerRect = scroller.getBoundingClientRect();
    const stickyBottom = stickyRef?.current?.getBoundingClientRect().bottom ?? scrollerRect.top;
    const { scrollBy, moves } = planReorder(before.rows, rows, {
      top: Math.max(scrollerRect.top, stickyBottom) - listTop,
      bottom: scrollerRect.bottom - listTop,
    });
    if (scrollBy !== 0) scroller.scrollTop += scrollBy;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const elements = new Map<string, HTMLElement>();
    for (const element of list.querySelectorAll<HTMLElement>(':scope > [data-reorder-key]')) elements.set(element.dataset.reorderKey!, element);

    moves.forEach(({ key, kind, offset }, i) => {
      const element = elements.get(key);
      // Too far from the visible part to be in the page.
      if (!element) return;
      if (kind === 'appear') {
        play(running.current, key, element, [{ opacity: 0 }, { opacity: 1 }]);
        return;
      }
      // A row still sliding from the last change carries on from where it is.
      const current = running.current.has(key) ? new DOMMatrix(getComputedStyle(element).transform).m42 : 0;
      const start = offset + current;
      const neighbour = moves[offset < 0 ? i + 1 : i - 1];
      const leavesGap = element.dataset.reorderFill !== undefined && !(neighbour?.kind === 'slide' && neighbour.offset === offset);
      // The place a row has left would show the page through the group until the others have closed up.
      const gap = leavesGap ? [`0 ${-offset}px 0 var(--group)`, '0 0 0 var(--group)'] : null;
      play(running.current, key, element, [
        { transform: `translateY(${start}px)`, ...(gap && { boxShadow: gap[0] }) },
        { transform: 'none', ...(gap && { boxShadow: gap[1] }) },
      ]);
    });
  }, [listRef, scrollerRef, stickyRef, rows, contentKey]);
}
