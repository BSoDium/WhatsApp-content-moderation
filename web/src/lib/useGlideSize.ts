import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const DURATION_MS = 380;
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

const MEASURES = { height: 'offsetHeight', width: 'offsetWidth' } as const;

/** Glides an element from its last size to its new one when `phase` changes. Anything else resizes it at once. */
export function useGlideSize(ref: RefObject<HTMLElement | null>, dimension: keyof typeof MEASURES, phase: string, onSettled?: () => void) {
  const measure = MEASURES[dimension];
  const shownSize = useRef<number | null>(null);
  const settled = useRef(onSettled);

  useLayoutEffect(() => {
    settled.current = onSettled;
  });

  // Observed rather than read on change: by then the old content is gone. Midway through a glide this holds the size on screen, so a new one starts there.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => (shownSize.current = element[measure]));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, measure]);

  useLayoutEffect(() => {
    const element = ref.current;
    const from = shownSize.current;
    if (!element || from === null) return;
    const to = element[measure];
    if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      settled.current?.();
      return;
    }
    const glide = element.animate({ [dimension]: [`${from}px`, `${to}px`], overflow: ['clip', 'clip'] }, { duration: DURATION_MS, easing: EASING });
    glide.onfinish = () => settled.current?.();
    return () => glide.cancel();
  }, [ref, dimension, measure, phase]);
}
