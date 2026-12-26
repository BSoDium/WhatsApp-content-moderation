import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';

const FADE_IN = { duration: 0.15 };
const SWAP = { duration: 0.25 };

interface GhostSwapProps {
  // The space is changing width, because a contact is closing beside it.
  ghosted: boolean;
  // Whether the contents have loaded. Ghosts that are up wait for it.
  ready?: boolean;
  // Shapes without text, which can follow the changing width.
  ghost: ReactNode;
  children: ReactNode;
}

/**
 * Stands in for contents that would wrap again on every frame while their space
 * changes width. They are laid out out of sight at the page's final width, and
 * fade in once the space is there. Opened with nothing moving, there are no ghosts.
 */
export function GhostSwap({ ghosted, ready = true, ghost, children }: GhostSwapProps) {
  const [shown, setShown] = useState(ghosted);
  if (shown && !ghosted && ready) setShown(false);

  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)]', shown && 'overflow-x-clip')}>
      <motion.div
        initial={false}
        animate={{ opacity: shown ? 0 : 1 }}
        transition={SWAP}
        inert={shown}
        className="@container flex flex-col gap-6 [grid-area:1/1] lg:w-[calc(var(--page-width,100%+4rem)-4rem)]"
      >
        {children}
      </motion.div>
      <AnimatePresence>
        {shown && (
          <motion.div key="ghost" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FADE_IN }} exit={{ opacity: 0, transition: SWAP }} className="pointer-events-none [grid-area:1/1]">
            {ghost}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
