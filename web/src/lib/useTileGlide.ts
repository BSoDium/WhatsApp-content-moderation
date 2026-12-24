import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

const DURATION_MS = 320;
const EASING = 'cubic-bezier(0.2, 0, 0, 1)';
// A tile further away than about its own height was scrolled out of view or belongs to another layout; flying in from there would be noise.
const MAX_DISTANCE_PX = 120;

function tilePositions(root: HTMLElement): Map<string, { element: HTMLElement; rect: DOMRect }> {
  const positions = new Map<string, { element: HTMLElement; rect: DOMRect }>();
  for (const element of root.querySelectorAll<HTMLElement>('[data-shared-tile]')) {
    // The contact list stays mounted, hidden, behind the other pages.
    if (element.closest('[inert]')) continue;
    positions.set(element.dataset.sharedTile!, { element, rect: element.getBoundingClientRect() });
  }
  return positions;
}

/**
 * The tiles that two pages share are meant to be in the same place on both.
 * Where something above them differs, such as an error banner, this slides them
 * from the old place to the new one. Call the returned function just before
 * changing `page`.
 */
export function useTileGlide(rootRef: RefObject<HTMLElement | null>, page: string | null): () => void {
  const before = useRef<ReturnType<typeof tilePositions> | null>(null);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from || !rootRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [key, { element, rect }] of tilePositions(rootRef.current)) {
      const old = from.get(key)?.rect;
      if (!old) continue;
      const x = old.left - rect.left;
      const y = old.top - rect.top;
      const distance = Math.hypot(x, y);
      if (distance < 0.5 || distance > MAX_DISTANCE_PX) continue;
      element.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: DURATION_MS, easing: EASING });
    }
  }, [rootRef, page]);

  return useCallback(() => {
    before.current = rootRef.current && tilePositions(rootRef.current);
  }, [rootRef]);
}
