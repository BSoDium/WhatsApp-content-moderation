import { useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useElementSize } from '@/lib/useElementSize';
import { cn } from '@/lib/utils';

const TRANSITION = { duration: 0.3, ease: [0.32, 0.72, 0, 1] as [number, number, number, number] };
const INSTANT = { duration: 0 };

interface SmoothHeightProps {
  // For content that is dragged out of its box or wider than it: cut off at the top and bottom only, and only during a glide.
  openAtRest?: boolean;
  children: ReactNode;
}

/** Glides to the height of its content whenever that changes, instead of jumping there. */
export function SmoothHeight({ openAtRest = false, children }: SmoothHeightProps) {
  const [gliding, setGliding] = useState(false);
  const [contentRef, size] = useElementSize();
  const reduceMotion = useReducedMotion();

  return (
    // The margin and padding leave room for focus rings, which would be cut off otherwise.
    <motion.div
      initial={false}
      animate={{ height: size?.height ?? 'auto' }}
      transition={reduceMotion ? INSTANT : TRANSITION}
      onAnimationStart={() => setGliding(true)}
      onAnimationComplete={() => setGliding(false)}
      className={cn('-m-1', openAtRest ? gliding && 'overflow-y-clip' : 'overflow-hidden')}
    >
      <div ref={contentRef} className="p-1">
        {children}
      </div>
    </motion.div>
  );
}
