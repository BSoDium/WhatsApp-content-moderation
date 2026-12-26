import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

const SHIFT_PX = 6;
const ENTER = { duration: 0.28, delay: 0.1, ease: [0.22, 1, 0.36, 1] } as const;
const LEAVE = { duration: 0.12, ease: 'easeIn' } as const;

interface CrossFadeProps {
  // The contents fade into each other when this changes; anything else updates them in place.
  phase: string;
  className?: string;
  children: ReactNode;
}

/** Contents that take each other's place: the old one lifts out of focus, then the new one rises in, since two texts on top of each other can't be read. Needs a positioned parent, as the old one leaves the layout at once. */
export function CrossFade({ phase, className, children }: CrossFadeProps) {
  const still = useReducedMotion() ?? false;
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div
        key={phase}
        initial={{ opacity: 0, y: still ? 0 : SHIFT_PX, filter: still ? 'none' : 'blur(3px)' }}
        animate={{ opacity: 1, y: 0, filter: still ? 'none' : 'blur(0px)', transition: ENTER, transitionEnd: { filter: 'none', transform: 'none' } }}
        exit={{ opacity: 0, y: still ? 0 : -SHIFT_PX, filter: still ? 'none' : 'blur(3px)', transition: LEAVE }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
