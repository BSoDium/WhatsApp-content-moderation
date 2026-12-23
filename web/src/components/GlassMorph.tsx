import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { Dialog } from 'radix-ui';
import { GlassPill } from '@/components/GlassPill';
import { rubberBand } from '@/components/liquid-glass/engine';
import { watchGlassAnimation } from '@/lib/solidGlass';
import { useElementSize } from '@/lib/useElementSize';
import { cn } from '@/lib/utils';

// Width lags height and bounces more, so the glass wobbles like a drop instead of scaling like a box.
const OPEN_SPRINGS = {
  width: { type: 'spring', visualDuration: 0.42, bounce: 0.42 },
  height: { type: 'spring', visualDuration: 0.36, bounce: 0.38 },
} as const;
const CLOSE_SPRINGS = {
  width: { type: 'spring', visualDuration: 0.36, bounce: 0.4 },
  height: { type: 'spring', visualDuration: 0.32, bounce: 0.34 },
} as const;
const RESIZE_SPRING = { type: 'spring', visualDuration: 0.3, bounce: 0 } as const;
const PULL_BACK_SPRING = { type: 'spring', visualDuration: 0.3, bounce: 0.45 } as const;
const PULL_LIMIT_PX = 5;
const PANEL_START_SCALE = 0.8;
const OPEN_RADIUS_PX = 26;
// While it grows the glass drifts up and outwards, then comes down into its place a moment behind its size. Pinned to its corner it would only stretch.
const DRIFT_PX = { x: 22, y: 44 };
const DRIFT_SPRING = { type: 'spring', visualDuration: 0.5, bounce: 0.4, delay: 0.1 } as const;
const VIEWPORT_MARGIN_PX = 8;
// The press throws the pill down before it comes up.
const THROW_SPRING = { type: 'spring', stiffness: 420, damping: 24, velocity: 520 } as const;
const FADED = { opacity: 0, filter: 'blur(8px)' };
const SHARP = { opacity: 1, filter: 'blur(0px)' };

const MotionGlassPill = motion.create(GlassPill);

function mix(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

/** Past shut, the spring dips by a share of the pill, not of the much larger distance to the panel. */
function sizeAt(pill: number, panel: number, progress: number): number {
  return progress < 0 ? pill * (1 + progress) : mix(pill, panel, progress);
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
  const widthProgress = useMotionValue(0);
  const heightProgress = useMotionValue(0);
  const pullX = useMotionValue(0);
  const pullY = useMotionValue(0);
  const driftProgress = useMotionValue(0);
  const thrown = useMotionValue(0);
  const drift = useRef({ x: 0, y: 0 });
  const panelWidth = useMotionValue(0);
  const panelHeight = useMotionValue(0);

  const width = useTransform(() => sizeAt(pillSize?.width ?? 0, panelWidth.get(), widthProgress.get()));
  const height = useTransform(() => sizeAt(pillSize?.height ?? 0, panelHeight.get(), heightProgress.get()));
  const borderRadius = useTransform(() => {
    const travelled = Math.min(Math.max(heightProgress.get(), 0), 1);
    return Math.min(height.get() / 2, mix((pillSize?.height ?? 0) / 2, OPEN_RADIUS_PX, travelled));
  });
  const x = useTransform(() => pullX.get() + drift.current.x * (widthProgress.get() - driftProgress.get()));
  const y = useTransform(() => pullY.get() + thrown.get() + drift.current.y * (heightProgress.get() - driftProgress.get()));
  const pillScale = useTransform(() => 1 + Math.min(0, widthProgress.get()));
  const panelScale = useTransform(() => mix(PANEL_START_SCALE, 1, widthProgress.get()));
  const measured = panelSize !== null;

  useEffect(() => {
    if (!panelSize) return;
    panelWidth.set(panelSize.width);
    if (heightProgress.get() === 0 || reducedMotion) {
      panelHeight.set(panelSize.height);
      return;
    }
    const controls = animate(panelHeight, panelSize.height, RESIZE_SPRING);
    return () => controls.stop();
  }, [panelSize, panelWidth, panelHeight, heightProgress, reducedMotion]);

  useEffect(() => {
    if (open && !measured) return;
    const springs = open ? OPEN_SPRINGS : CLOSE_SPRINGS;
    const target = open ? 1 : 0;
    const controls = [
      animate(widthProgress, target, reducedMotion ? { duration: 0 } : springs.width),
      animate(heightProgress, target, reducedMotion ? { duration: 0 } : springs.height),
      animate(driftProgress, target, reducedMotion ? { duration: 0 } : open ? DRIFT_SPRING : springs.height),
    ];
    let current = true;
    void Promise.all(controls).then(() => {
      if (current && !open) setResting(true);
    });
    return () => {
      current = false;
      for (const control of controls) control.stop();
    };
  }, [open, measured, widthProgress, heightProgress, driftProgress, reducedMotion]);

  // After motion's frame, not during it: the engine would then take its turn first on every following frame, and the glass would trail its contents.
  const redrawGlass = () => queueMicrotask(() => glassRef.current?.dispatchEvent(new Event('glass-measure')));
  useMotionValueEvent(width, 'change', redrawGlass);
  useMotionValueEvent(height, 'change', redrawGlass);
  useMotionValueEvent(x, 'change', redrawGlass);
  useMotionValueEvent(y, 'change', redrawGlass);

  function handlePan(_event: PointerEvent, { offset }: PanInfo): void {
    if (!resting || reducedMotion) return;
    const distance = Math.hypot(offset.x, offset.y);
    const share = distance > 0 ? rubberBand(distance, PULL_LIMIT_PX) / distance : 0;
    pullX.set(offset.x * share);
    pullY.set(offset.y * share);
  }

  function letGo(): void {
    animate(pullX, 0, PULL_BACK_SPRING);
    animate(pullY, 0, PULL_BACK_SPRING);
  }

  function startDrift(): void {
    const box = glassRef.current?.getBoundingClientRect();
    if (!box || reducedMotion) return;
    const room = align === 'start' ? box.left : window.innerWidth - box.right;
    const sideways = Math.min(DRIFT_PX.x, Math.max(0, room - VIEWPORT_MARGIN_PX));
    drift.current = {
      x: align === 'start' ? -sideways : sideways,
      y: -Math.min(DRIFT_PX.y, Math.max(0, box.top - VIEWPORT_MARGIN_PX)),
    };
    animate(thrown, 0, THROW_SPRING);
  }

  function handleOpenChange(next: boolean): void {
    if (next) {
      setResting(false);
      if (resting) startDrift();
    }
    watchGlassAnimation();
    setOpen(next);
  }

  const edge = align === 'start' ? 'left-0' : 'right-0';

  // data-glass-skip: the glass would otherwise draw a blurred copy of what lies on it, as if it were behind.
  return (
    <Dialog.Root modal={false} open={open} onOpenChange={handleOpenChange}>
      <motion.div
        data-glass-expanded={resting ? undefined : ''}
        className={cn('relative z-10 flex max-w-full min-w-0 transition-[scale] duration-200 ease-out select-none [&_img]:pointer-events-none', resting && 'motion-safe:hover:scale-103')}
        style={{ x, y }}
        onPan={handlePan}
        onPanEnd={letGo}
      >
        <MotionGlassPill
          ref={glassRef}
          placement={resting ? 'resting' : 'panel'}
          className={cn('absolute! top-0', edge, !resting && 'shadow-lg')}
          style={pillSize ? { width, height, borderRadius } : { width: '100%', height: '100%' }}
        />
        <Dialog.Trigger
          ref={pillRef}
          data-glass-skip=""
          aria-label={triggerLabel}
          className="relative flex max-w-full min-w-0 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <motion.span className="flex min-w-0" style={{ scale: pillScale, originX: align === 'start' ? 0 : 1, originY: 0 }} initial={false} animate={open ? FADED : SHARP} transition={{ duration: open ? 0.16 : 0.24, delay: open ? 0 : 0.14 }}>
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
                  style={{ scale: panelScale, originX: align === 'start' ? 0 : 1, originY: 0 }}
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
