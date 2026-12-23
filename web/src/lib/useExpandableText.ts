import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

const DURATION_MS = 350;
const EASING = 'cubic-bezier(0.19, 0, 0, 1)';

interface ExpandableText {
  expanded: boolean;
  // Stays false until a collapse has finished, so the text is only cut once its box is down to size.
  clipped: boolean;
  toggle: () => void;
}

/**
 * Expands the `[data-truncatable]` texts inside a container, animating each
 * one's height so that whatever is below it slides instead of jumping. Can be
 * reversed midway. Callers clip the texts while `clipped` is true.
 */
export function useExpandableText(containerRef: RefObject<HTMLElement | null>): ExpandableText {
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(true);
  const running = useRef<Animation[]>([]);

  function cancelRunning() {
    for (const animation of running.current) animation.cancel();
    running.current = [];
  }

  useEffect(() => cancelRunning, []);

  function toggle() {
    const next = !expanded;
    const texts = [...(containerRef.current?.querySelectorAll<HTMLElement>('[data-truncatable]') ?? [])];
    const heights = () => texts.map((text) => text.getBoundingClientRect().height);

    const from = heights();
    cancelRunning();
    flushSync(() => {
      setExpanded(next);
      setClipped(!next);
    });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const to = heights();
    if (!next) flushSync(() => setClipped(false));

    const animations = texts.map((text, i) =>
      text.animate({ height: [`${from[i]}px`, `${to[i]}px`] }, { duration: DURATION_MS, easing: EASING, fill: next ? 'none' : 'forwards' }),
    );
    running.current = animations;
    if (next) return;

    Promise.all(animations.map((animation) => animation.finished))
      .then(() => {
        flushSync(() => setClipped(true));
        cancelRunning();
      })
      // Cancelled: the row was reopened midway, or unmounted.
      .catch(() => {});
  }

  return { expanded, clipped, toggle };
}
