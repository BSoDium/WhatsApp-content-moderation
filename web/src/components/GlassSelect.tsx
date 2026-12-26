import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from 'motion/react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectLabel, SelectList, SelectTrigger, SelectValue } from '@ui-sdk/react/select';
import { ChoiceCapsule } from '@/components/ChoiceCapsule';
import { GlassPill } from '@/components/GlassPill';
import { CHOICE_CAPSULE } from '@/lib/choiceCapsule';
import { watchGlassAnimation } from '@/lib/solidGlass';
import { cn } from '@/lib/utils';

const CAPSULE_HEIGHT_PX = 32;
const OPEN_RADIUS_PX = 22;
// Width lags height and bounces more, like the profile menu, only quicker: a list is opened far more often.
const OPEN_SPRINGS = {
  width: { type: 'spring', visualDuration: 0.33, bounce: 0.42 },
  height: { type: 'spring', visualDuration: 0.28, bounce: 0.36 },
} as const;
const CLOSE_SPRINGS = {
  width: { type: 'spring', visualDuration: 0.26, bounce: 0.36 },
  height: { type: 'spring', visualDuration: 0.23, bounce: 0.3 },
} as const;
// By now the last of the wobble is under a pixel, and the capsule takes over from the list's glass.
const CLOSED_AFTER_MS = 500;
// While it grows the glass drifts back past the capsule, then comes into its place a moment behind its size.
const DRIFT_PX = 14;
const DRIFT_SPRING = { type: 'spring', visualDuration: 0.38, bounce: 0.4, delay: 0.06 } as const;
// One leaves before the other comes, or their texts would lie over each other.
const OPEN_FADES = { label: { duration: 0.07 }, list: { duration: 0.16, delay: 0.06 } } as const;
const CLOSE_FADES = { label: { duration: 0.14, delay: 0.08 }, list: { duration: 0.09 } } as const;
const FADE_BLUR_PX = 6;
const LIST_START_SCALE = 0.86;
const INSTANT = { duration: 0 } as const;
// The kit removes the list once no animation runs on it, and can't see those made here. This one outlasts CLOSED_AFTER_MS, with room for a slow device.
const STAY_WHILE_CLOSING = 'data-ending-style:pointer-events-none data-ending-style:animate-[stay_1200ms_linear]';
// Further than this, a held mouse is on its way to an option.
const DRAG_START_PX = 6;

const CAPSULE_CONTENT = 'flex min-w-0 flex-1 items-center justify-between gap-2';
const CHEVRON = 'size-3.5 shrink-0 stroke-[2.4] text-foreground/60';

const MotionGlassPill = motion.create(GlassPill);

export interface GlassSelectOption {
  value: string;
  label: string;
  // A second, quieter line in the list.
  detail?: string;
}

interface GlassSelectProps {
  // For screen readers: a row's title already says it on the page.
  label: string;
  value: string;
  options: GlassSelectOption[];
  disabled?: boolean;
  describedBy?: string;
  align?: 'start' | 'end';
  className?: string;
  onValueChange: (value: string) => void;
}

/** A capsule of glass that grows into its list, as the profile pill grows into its menu. */
export function GlassSelect({ label, value, options, disabled, describedBy, align = 'end', className, onValueChange }: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value)?.label;
  const capsuleRef = useRef<HTMLDivElement>(null);
  const capsuleOpacity = useMotionValue(1);
  const [pressed, holdPress] = usePressInPlace();

  return (
    <Select
      value={value}
      disabled={disabled}
      onOpenChange={(next: boolean) => {
        watchGlassAnimation();
        setOpen(next);
      }}
      onValueChange={(next: string | null) => {
        if (next !== null && next !== value) onValueChange(next);
      }}
    >
      <SelectLabel className="sr-only">{label}</SelectLabel>
      <ChoiceCapsule ref={capsuleRef} disabled={disabled} glassOpacity={capsuleOpacity} className={className}>
        <SelectTrigger data-glass-skip="" aria-describedby={describedBy} className={CHOICE_CAPSULE} onPointerDown={holdPress}>
          <motion.span className={CAPSULE_CONTENT} style={{ opacity: capsuleOpacity }}>
            <SelectValue className="min-w-0 truncate">{chosen}</SelectValue>
            <ChevronsUpDown className={CHEVRON} aria-hidden="true" />
          </motion.span>
        </SelectTrigger>
      </ChoiceCapsule>
      <SelectContent align={align} sideOffset={-CAPSULE_HEIGHT_PX} collisionPadding={12} className={cn('min-w-(--anchor-width) overflow-visible bg-transparent max-w-[min(20rem,calc(100vw-1.5rem))] text-sm text-foreground outline-none', STAY_WHILE_CLOSING, pressed && 'pointer-events-none')}>
        <GrowingList open={open} capsuleRef={capsuleRef} capsuleOpacity={capsuleOpacity} chosen={chosen} options={options} />
      </SelectContent>
    </Select>
  );
}

/** Whether the mouse is still down where it opened the list. The list lies over the capsule, so letting go there would choose whatever option came up under it. */
function usePressInPlace(): [boolean, (event: ReactPointerEvent) => void] {
  const [pressed, setPressed] = useState(false);
  const release = useRef<() => void>(undefined);
  useEffect(() => () => release.current?.(), []);

  function hold({ pointerType, clientX, clientY }: ReactPointerEvent): void {
    if (pointerType !== 'mouse') return;
    release.current?.();
    const listening = new AbortController();
    const end = () => {
      listening.abort();
      setPressed(false);
    };
    release.current = end;
    setPressed(true);
    window.addEventListener('pointermove', (move) => Math.hypot(move.clientX - clientX, move.clientY - clientY) > DRAG_START_PX && end(), { signal: listening.signal });
    // The click comes right after these, and must still miss the list.
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => setTimeout(end), { signal: listening.signal });
  }
  return [pressed, hold];
}

interface GrowingListProps {
  open: boolean;
  capsuleRef: RefObject<HTMLDivElement | null>;
  capsuleOpacity: MotionValue<number>;
  chosen?: string;
  options: GlassSelectOption[];
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const EMPTY_BOX: Box = { left: 0, top: 0, width: 0, height: 0 };

function mix(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

/** Past shut, the spring dips by a share of the capsule, not of the much larger distance to the list. */
function sizeAt(capsule: number, list: number, progress: number): number {
  return progress < 0 ? capsule * (1 + progress) : mix(capsule, list, progress);
}

/** Keeps the capsule centred while it dips. */
function edgeAt(edge: number, capsule: number, progress: number): number {
  return progress < 0 ? edge - (capsule * progress) / 2 : mix(edge, 0, progress);
}

function GrowingList({ open, capsuleRef, capsuleOpacity, chosen, options }: GrowingListProps) {
  const reducedMotion = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const glassRef = useRef<HTMLDivElement>(null);
  // Where the capsule is, seen from the list.
  const start = useRef(EMPTY_BOX);
  const full = useRef(EMPTY_BOX);
  const across = useMotionValue(0);
  const down = useMotionValue(0);
  const shown = useMotionValue(0);
  const listOpacity = useMotionValue(0);
  const labelOpacity = useMotionValue(1);
  const settled = useMotionValue(0);
  const originX = useMotionValue(1);
  const originY = useMotionValue(0);

  const left = useTransform(() => edgeAt(start.current.left, start.current.width, across.get()));
  const top = useTransform(() => edgeAt(start.current.top, start.current.height, down.get()));
  const width = useTransform(() => sizeAt(start.current.width, full.current.width, across.get()));
  const height = useTransform(() => sizeAt(start.current.height, full.current.height, down.get()));
  const x = useTransform(() => (originX.get() * 2 - 1) * DRIFT_PX * 0.5 * (across.get() - settled.get()));
  const y = useTransform(() => (originY.get() * 2 - 1) * DRIFT_PX * (down.get() - settled.get()));
  const listScale = useTransform(() => mix(LIST_START_SCALE, 1, across.get()));
  const listFilter = useTransform(() => (listOpacity.get() < 1 ? `blur(${(1 - listOpacity.get()) * FADE_BLUR_PX}px)` : 'none'));
  const capsuleLeft = useMotionValue(0);
  const capsuleTop = useMotionValue(0);
  const capsuleWidth = useMotionValue(0);
  const borderRadius = useTransform(() => Math.min(height.get() / 2, mix(CAPSULE_HEIGHT_PX / 2, OPEN_RADIUS_PX, Math.min(Math.max(down.get(), 0), 1))));
  const clipPath = useTransform(() => {
    const right = full.current.width - left.get() - width.get();
    const bottom = full.current.height - top.get() - height.get();
    return `inset(${top.get()}px ${right}px ${bottom}px ${left.get()}px round ${borderRadius.get()}px)`;
  });

  useEffect(() => {
    let controls: { stop: () => void }[] = [];
    let handover: number | undefined;
    // The list gets its place on the page after this effect.
    const frame = requestAnimationFrame(() => {
      const list = frameRef.current?.getBoundingClientRect();
      const capsule = capsuleRef.current?.getBoundingClientRect();
      if (!list || !capsule) return;
      full.current = { left: 0, top: 0, width: list.width, height: list.height };
      start.current = { left: capsule.left - list.left, top: capsule.top - list.top, width: capsule.width, height: capsule.height };
      capsuleLeft.set(start.current.left);
      capsuleTop.set(start.current.top);
      capsuleWidth.set(capsule.width);
      originX.set((capsule.left + capsule.width / 2 - list.left) * 2 < list.width ? 0 : 1);
      originY.set((capsule.top + capsule.height / 2 - list.top) * 2 < list.height ? 0 : 1);
      const target = open ? 1 : 0;
      const springs = open ? OPEN_SPRINGS : CLOSE_SPRINGS;
      const fades = open ? OPEN_FADES : CLOSE_FADES;
      shown.set(1);
      capsuleOpacity.set(0);
      controls = [
        animate(across, target, reducedMotion ? INSTANT : springs.width),
        animate(down, target, reducedMotion ? INSTANT : springs.height),
        animate(listOpacity, target, reducedMotion ? INSTANT : fades.list),
        animate(labelOpacity, 1 - target, reducedMotion ? INSTANT : fades.label),
        animate(settled, target, reducedMotion ? INSTANT : open ? DRIFT_SPRING : springs.height),
      ];
      if (open) return;
      handover = window.setTimeout(() => {
        capsuleOpacity.set(1);
        shown.set(0);
      }, reducedMotion ? 0 : CLOSED_AFTER_MS);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(handover);
      for (const control of controls) control.stop();
    };
    // Motion values never change identity.
  }, [open, reducedMotion, capsuleRef, capsuleOpacity]);

  useEffect(() => () => capsuleOpacity.set(1), [capsuleOpacity]);

  // After motion's frame, not during it, or the glass would trail the list by a frame.
  const redrawGlass = () => queueMicrotask(() => glassRef.current?.dispatchEvent(new Event('glass-measure')));
  useMotionValueEvent(width, 'change', redrawGlass);
  useMotionValueEvent(height, 'change', redrawGlass);
  useMotionValueEvent(x, 'change', redrawGlass);
  useMotionValueEvent(y, 'change', redrawGlass);

  return (
    <div ref={frameRef}>
      <motion.div className="relative" style={{ x, y, opacity: shown }}>
        <MotionGlassPill ref={glassRef} placement="panel" data-glass-skip="" className="absolute! shadow-lg" style={{ left, top, width, height, borderRadius }} />
        <motion.div
          aria-hidden="true"
          data-glass-skip=""
          className="pointer-events-none absolute flex h-8 pr-2.5 pl-3.5 font-medium whitespace-nowrap"
          style={{ left: capsuleLeft, top: capsuleTop, width: capsuleWidth, opacity: labelOpacity }}
        >
          <span className={CAPSULE_CONTENT}>
            <span className="min-w-0 truncate">{chosen}</span>
            <ChevronsUpDown className={CHEVRON} />
          </span>
        </motion.div>
        <motion.div data-glass-skip="" className="relative" style={{ opacity: listOpacity, clipPath }}>
          <motion.div style={{ scale: listScale, originX, originY, filter: listFilter }}>
            <Choices options={options} />
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}

function Choices({ options }: { options: GlassSelectOption[] }) {
  return (
    <SelectList className="max-h-72 overflow-y-auto overscroll-contain rounded-[22px] p-1 outline-none">
      {options.map((option) => (
        <SelectItem
          key={option.value}
          value={option.value}
          label={option.label}
          className="relative flex min-h-9 items-center gap-3 rounded-[18px] px-3.5 py-1.5 font-medium outline-none select-none data-[highlighted]:bg-foreground/8 pointer-coarse:min-h-11"
        >
          <span className="min-w-0 flex-1 wrap-anywhere">
            {option.label}
            {option.detail && <span className="block text-xs font-normal text-foreground/70">{option.detail}</span>}
          </span>
          <span className="size-4 shrink-0">
            <SelectItemIndicator>
              <Check className="size-4 stroke-[2.4]" aria-hidden="true" />
            </SelectItemIndicator>
          </span>
        </SelectItem>
      ))}
    </SelectList>
  );
}
