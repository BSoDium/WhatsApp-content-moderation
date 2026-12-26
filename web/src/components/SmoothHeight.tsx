import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useElementSize } from '@/lib/useElementSize';

const TRANSITION = { duration: 0.3, ease: [0.32, 0.72, 0, 1] as [number, number, number, number] };
const INSTANT = { duration: 0 };

/** Glides to the height of its content whenever that changes, instead of jumping there. */
export function SmoothHeight({ children }: { children: ReactNode }) {
  const [contentRef, size] = useElementSize();
  const reduceMotion = useReducedMotion();

  return (
    // The margin and padding leave room for focus rings, which would be cut off otherwise.
    <motion.div initial={false} animate={{ height: size?.height ?? 'auto' }} transition={reduceMotion ? INSTANT : TRANSITION} className="-m-1 overflow-hidden">
      <div ref={contentRef} className="p-1">
        {children}
      </div>
    </motion.div>
  );
}
