import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react';
import { Dialog } from 'radix-ui';
import { GlassPill } from '@/components/GlassPill';
import { useElementSize } from '@/lib/useElementSize';
import { cn } from '@/lib/utils';

const OPEN_SPRING = { type: 'spring', visualDuration: 0.42, bounce: 0.2 } as const;
const CLOSE_SPRING = { type: 'spring', visualDuration: 0.36, bounce: 0.12 } as const;
const RESIZE_SPRING = { type: 'spring', visualDuration: 0.3, bounce: 0 } as const;
const PULL_BACK = { bounceStiffness: 420, bounceDamping: 22 };
const PULL_ELASTICITY = 0.12;
const OPEN_RADIUS_PX = 26;
// Extra corner radius halfway through, so the glass swells like a drop instead of stretching like a box.
const SWELL_RADIUS_PX = 28;
const FADED = { opacity: 0, filter: 'blur(8px)' };
const SHARP = { opacity: 1, filter: 'blur(0px)' };

const MotionGlassPill = motion.create(GlassPill);

function mix(from: number, to: number, progress: number): number {
  return Math.max(0, from + (to - from) * progress);
}

interface GlassMorphProps {
  triggerLabel: string;
  // What the pill shows while it is shut.
  pill: ReactNode;
  align: 'start' | 'end';
  className?: string;
  children: ReactNode;
}

/**
 * A glass pill that grows into a panel and shrinks back, as one body of glass.
 * The kit's popover hands over between two glasses instead, which leaves an
 * empty bubble on screen while the contents of one swap for the other's.
 *
 * `children` must contain a `Dialog.Title`. The panel grows in place, so
 * ancestors must not clip it.
 */
export function GlassMorph({ triggerLabel, pill, align, className, children }: GlassMorphProps) {
  const [open, setOpen] = useState(false);
  const [resting, setResting] = useState(true);
  const reducedMotion = useReducedMotion();
  const glassRef = useRef<HTMLDivElement>(null);
  const [pillRef, pillSize] = useElementSize();
  const [panelRef, panelSize] = useElementSize();
  const progress = useMotionValue(0);
  const panelWidth = useMotionValue(0);
  const panelHeight = useMotionValue(0);

  const width = useTransform(() => mix(pillSize?.width ?? 0, panelWidth.get(), progress.get()));
  const height = useTransform(() => mix(pillSize?.height ?? 0, panelHeight.get(), progress.get()));
  const borderRadius = useTransform(() => {
    const travelled = Math.min(Math.max(progress.get(), 0), 1);
    const swell = SWELL_RADIUS_PX * 4 * travelled * (1 - travelled);
    return Math.min(height.get() / 2, mix((pillSize?.height ?? 0) / 2, OPEN_RADIUS_PX, travelled) + swell);
  });
  const measured = panelSize !== null;

  useEffect(() => {
    if (!panelSize) return;
    panelWidth.set(panelSize.width);
    if (progress.get() === 0 || reducedMotion) {
      panelHeight.set(panelSize.height);
      return;
    }
    const controls = animate(panelHeight, panelSize.height, RESIZE_SPRING);
    return () => controls.stop();
  }, [panelSize, panelWidth, panelHeight, progress, reducedMotion]);

  useEffect(() => {
    if (open && !measured) return;
    const spring = open ? OPEN_SPRING : CLOSE_SPRING;
    const controls = animate(progress, open ? 1 : 0, {
      ...(reducedMotion ? { duration: 0 } : spring),
      onComplete: () => {
        if (!open) setResting(true);
      },
    });
    return () => controls.stop();
  }, [open, measured, progress, reducedMotion]);

  useMotionValueEvent(height, 'change', () => glassRef.current?.dispatchEvent(new Event('glass-measure')));

  function handleOpenChange(next: boolean): void {
    if (next) setResting(false);
    setOpen(next);
  }

  const edge = align === 'start' ? 'left-0' : 'right-0';

  // data-glass-skip: the glass would otherwise draw a blurred copy of what lies on it, as if it were behind.
  return (
    <Dialog.Root modal={false} open={open} onOpenChange={handleOpenChange}>
      <motion.div
        data-glass-expanded={resting ? undefined : ''}
        className={cn('relative z-10 flex max-w-full min-w-0 transition-[scale] duration-200 ease-out select-none [&_img]:pointer-events-none', resting && 'motion-safe:hover:scale-103')}
        drag={resting && !reducedMotion}
        dragConstraints={{ top: 0, right: 0, bottom: 0, left: 0 }}
        dragElastic={PULL_ELASTICITY}
        dragTransition={PULL_BACK}
      >
        <MotionGlassPill
          ref={glassRef}
          frosted={!resting}
          className={cn('absolute! top-0', edge, !resting && 'shadow-lg')}
          style={pillSize ? { width, height, borderRadius } : { width: '100%', height: '100%' }}
        />
        <Dialog.Trigger
          ref={pillRef}
          data-glass-skip=""
          aria-label={triggerLabel}
          className="relative flex max-w-full min-w-0 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <motion.span className="flex min-w-0" initial={false} animate={open ? FADED : SHARP} transition={{ duration: open ? 0.16 : 0.24, delay: open ? 0 : 0.14 }}>
            {pill}
          </motion.span>
        </Dialog.Trigger>
        <AnimatePresence>
          {open && (
            <motion.div key="panel" data-glass-skip="" className={cn('absolute top-0 overflow-hidden', edge)} style={{ width, height, borderRadius }}>
              <Dialog.Content asChild forceMount aria-describedby={undefined}>
                <motion.div
                  ref={panelRef}
                  className={cn('absolute top-0 outline-none', edge, className)}
                  initial={FADED}
                  animate={{ ...SHARP, transition: { duration: 0.26, delay: 0.1 } }}
                  exit={{ ...FADED, transition: { duration: 0.16 } }}
                >
                  {children}
                </motion.div>
              </Dialog.Content>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </Dialog.Root>
  );
}
