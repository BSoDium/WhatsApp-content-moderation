import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, X } from 'lucide-react';
import { GlassPill } from '@/components/GlassPill';
import { PillButton } from '@/components/PillButton';
import { useSaveFeedback } from '@/lib/useSaveFeedback';

const REPOSITORY_URL = 'https://github.com/BSoDium/WhatsApp-curtain';
const HIDE_PARAMS = ['hideBanner', 'update'];
const FADE = { duration: 0.2, ease: 'easeOut' } as const;
const INSTANT = { duration: 0 };
const RISE_PX = 8;

/** Says that nothing here is real. It has the place of the app's own floating pill, so it steps aside while a save is reported, and stays away when the address asks for the update notice. */
export function DemoBanner() {
  const [dismissed, setDismissed] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return HIDE_PARAMS.some((param) => params.has(param));
  });
  const { phase, failures } = useSaveFeedback();
  const reduceMotion = useReducedMotion();
  const shown = !dismissed && phase === 'idle' && failures.length === 0;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(calc(var(--floating-bottom)+4.5rem),calc(var(--keyboard-height)+0.5rem))] z-40 flex justify-center px-4 lg:bottom-6">
      <AnimatePresence initial={false}>
        {shown && (
          <motion.div
            role="note"
            initial={{ opacity: 0, y: reduceMotion ? 0 : RISE_PX }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={reduceMotion ? INSTANT : FADE}
            className="pointer-events-auto flex max-w-full"
          >
            <GlassPill placement="floating" data-glass-skip="" className="min-h-10 min-w-0 gap-2 rounded-[1.25rem] py-1.5 pr-1.5 pl-4 text-sm text-foreground">
              <div className="relative min-w-0 leading-5 sm:flex sm:items-baseline sm:gap-2">
                <p className="font-medium whitespace-nowrap">Live demo</p>
                <p className="text-xs leading-4 text-foreground/70 sm:text-sm">Everything here is made up and resets on reload.</p>
              </div>
              <PillButton asChild className="ml-1">
                <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
                  Source
                  <ArrowUpRight aria-hidden="true" />
                </a>
              </PillButton>
              <PillButton size="icon-sm" className="px-0" aria-label="Dismiss" onClick={() => setDismissed(true)}>
                <X />
              </PillButton>
            </GlassPill>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
