import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { scrollParent } from './scrollParent';

const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
const DURATION_S = 0.45;

interface Disclosure {
  open: boolean;
  // Stays true until the content has finished closing.
  rendered: boolean;
  contentRef: RefObject<HTMLDivElement | null>;
  toggle: () => void;
}

/**
 * Opens and closes a block of content by its height. When closing leaves less
 * to scroll than the current position, the position glides to where it will end
 * up along with the height; the browser alone would cut it short in one frame.
 * With `initiallyOpen` the content is there from the start, without the animation.
 */
export function useDisclosure(initiallyOpen = false): Disclosure {
  const [open, setOpen] = useState(initiallyOpen);
  const [rendered, setRendered] = useState(initiallyOpen);
  const appearsOpen = useRef(initiallyOpen);
  const contentRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;

    const from = content.offsetHeight;
    const to = open ? content.scrollHeight : 0;
    const scroller = scrollParent(content);
    const scrollFrom = scroller.scrollTop;
    const scrollEnd = scroller.scrollHeight - scroller.clientHeight - (content.offsetHeight - to);
    const scrollTo = open ? scrollFrom : Math.max(0, Math.min(scrollFrom, scrollEnd));
    const opacityFrom = from === 0 ? 0 : Number(getComputedStyle(content).opacity);

    function step(progress: number) {
      content!.style.height = `${from + (to - from) * progress}px`;
      content!.style.opacity = String(opacityFrom + (Number(open) - opacityFrom) * progress);
      if (scrollTo !== scrollFrom) scroller.scrollTop = scrollFrom + (scrollTo - scrollFrom) * progress;
    }

    function finish() {
      if (!open) {
        setRendered(false);
        return;
      }
      // Free to grow with its content, and focus rings are no longer cut off.
      content!.style.height = '';
      content!.style.overflow = '';
    }

    if (appearsOpen.current) {
      appearsOpen.current = false;
      finish();
      return;
    }
    content.style.overflow = 'hidden';
    if (reduceMotion) {
      step(1);
      finish();
      return;
    }
    const controls = animate(0, 1, { duration: DURATION_S, ease: EASE, onUpdate: step, onComplete: finish });
    return () => controls.stop();
  }, [open, reduceMotion]);

  function toggle() {
    setRendered(true);
    setOpen(!open);
  }

  return { open, rendered, contentRef, toggle };
}
