import { useCallback, useEffect, useRef, type RefObject } from 'react';

const TAKEOVER_EVENTS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

/**
 * Keeps something that grows after a press in view, as it would otherwise grow
 * under a phone's tab bar. Following starts with `follow` and ends for good
 * with the next thing the operator does, so the page never moves under them.
 */
export function useFollowIntoView(ref: RefObject<HTMLElement | null>) {
  const following = useRef(false);

  useEffect(() => {
    const stop = () => (following.current = false);
    for (const type of TAKEOVER_EVENTS) window.addEventListener(type, stop, { passive: true, capture: true });
    return () => {
      for (const type of TAKEOVER_EVENTS) window.removeEventListener(type, stop, { capture: true });
    };
  }, []);

  const follow = useCallback(() => {
    following.current = true;
  }, []);

  const showWhole = useCallback(() => {
    if (following.current) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [ref]);

  return { follow, showWhole };
}
