import type { ReactNode } from 'react';
import { motion, useReducedMotion, type Transition } from 'motion/react';

// Material 3's "emphasized decelerate" curve.
const EASE: [number, number, number, number] = [0.19, 0, 0, 1];
const INSTANT: Transition = { duration: 0 };
const SPACE_S = 0.3;
// The emphasized curve has opened most of the height by this point, so content fading in never sits under the clip.
const ENTER_FADE_DELAY_S = 0.15;
const ENTER_FADE_S = 0.2;
const EXIT_FADE_S = 0.12;
const EXIT_COLLAPSE_DELAY_S = 0.05;
const DEFAULT_SPACING = '1rem';

interface BannerRevealProps {
  children: ReactNode;
  // False for content present with the first data: it is part of the settled layout, not an event.
  animate?: boolean;
  // The gap above it, which opens and closes with it.
  spacing?: string;
}

/**
 * Reveals a banner by opening its space first and fading the content in once
 * there is room for it, and the reverse on exit (fade, then collapse). Fading
 * and growing at the same time clips the content while the height catches up.
 * Must be a direct, keyed child of `AnimatePresence`.
 */
export function BannerReveal({ children, animate = true, spacing = DEFAULT_SPACING }: BannerRevealProps) {
  const reduceMotion = useReducedMotion();
  const instant = reduceMotion || !animate;
  const timed = (transition: Transition): Transition => (instant ? INSTANT : transition);

  const enterSpace = timed({ duration: SPACE_S, ease: EASE });
  const exitSpace = timed({ delay: EXIT_COLLAPSE_DELAY_S, duration: SPACE_S, ease: EASE });

  return (
    <motion.div
      initial={{ height: 0, marginTop: 0, opacity: 0 }}
      animate={{
        height: 'auto',
        marginTop: spacing,
        opacity: 1,
        transition: { height: enterSpace, marginTop: enterSpace, opacity: timed({ delay: ENTER_FADE_DELAY_S, duration: ENTER_FADE_S, ease: EASE }) },
      }}
      exit={{
        height: 0,
        marginTop: 0,
        opacity: 0,
        transition: { height: exitSpace, marginTop: exitSpace, opacity: timed({ duration: EXIT_FADE_S, ease: EASE }) },
      }}
      className="overflow-hidden"
    >
      {children}
    </motion.div>
  );
}
