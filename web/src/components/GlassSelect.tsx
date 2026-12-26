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
const OPEN_SPRINGS = {
  width: { type: 'spring', visualDuration: 0.2, bounce: 0.24 },
  height: { type: 'spring', visualDuration: 0.17, bounce: 0.22 },
} as const;
const CLOSE_TWEEN = { duration: 0.16, ease: [0.3, 0, 0.2, 1] } as const;
const INSTANT = { duration: 0 } as const;
// The kit removes the list once no animation runs on it, and can't see those made here. This one outlasts CLOSE_TWEEN by a frame or two.
const STAY_WHILE_CLOSING = 'data-ending-style:animate-[stay_200ms_linear]';

// Further than this, a held mouse is on its way to an option.
const DRAG_START_PX = 6;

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
          <span className={cn('flex min-w-0 flex-1 items-center justify-between gap-2 transition-opacity', open ? 'opacity-0 duration-75' : 'duration-150')}>
            <SelectValue className="min-w-0 truncate">{options.find((option) => option.value === value)?.label}</SelectValue>
            <ChevronsUpDown className="size-3.5 shrink-0 stroke-[2.4] text-foreground/60" aria-hidden="true" />
          </span>
        </SelectTrigger>
      </ChoiceCapsule>
      <SelectContent align={align} sideOffset={-CAPSULE_HEIGHT_PX} collisionPadding={12} className={cn('min-w-(--anchor-width) overflow-visible bg-transparent max-w-[min(20rem,calc(100vw-1.5rem))] text-sm text-foreground outline-none', STAY_WHILE_CLOSING, pressed && 'pointer-events-none')}>
        <GrowingList open={open} capsuleRef={capsuleRef} capsuleOpacity={capsuleOpacity} options={options} />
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

function GrowingList({ open, capsuleRef, capsuleOpacity, options }: GrowingListProps) {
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

  const left = useTransform(() => mix(start.current.left, 0, across.get()));
  const top = useTransform(() => mix(start.current.top, 0, down.get()));
  const width = useTransform(() => mix(start.current.width, full.current.width, across.get()));
  const height = useTransform(() => mix(start.current.height, full.current.height, down.get()));
  const borderRadius = useTransform(() => Math.min(height.get() / 2, mix(CAPSULE_HEIGHT_PX / 2, OPEN_RADIUS_PX, Math.min(Math.max(down.get(), 0), 1))));
  const clipPath = useTransform(() => {
    const right = full.current.width - left.get() - width.get();
    const bottom = full.current.height - top.get() - height.get();
    return `inset(${top.get()}px ${right}px ${bottom}px ${left.get()}px round ${borderRadius.get()}px)`;
  });

  useEffect(() => {
    let controls: { stop: () => void }[] = [];
    // The list gets its place on the page after this effect.
    const frame = requestAnimationFrame(() => {
      const list = frameRef.current?.getBoundingClientRect();
      const capsule = capsuleRef.current?.getBoundingClientRect();
      if (!list || !capsule) return;
      full.current = { left: 0, top: 0, width: list.width, height: list.height };
      start.current = { left: capsule.left - list.left, top: capsule.top - list.top, width: capsule.width, height: capsule.height };
      const target = open ? 1 : 0;
      shown.set(1);
      capsuleOpacity.set(0);
      const settle = animate(across, target, reducedMotion ? INSTANT : open ? OPEN_SPRINGS.width : CLOSE_TWEEN);
      controls = [
        settle,
        animate(down, target, reducedMotion ? INSTANT : open ? OPEN_SPRINGS.height : CLOSE_TWEEN),
        animate(listOpacity, target, reducedMotion ? INSTANT : { duration: open ? 0.12 : 0.08 }),
      ];
      void settle.then(() => {
        if (open || across.get() !== 0) return;
        capsuleOpacity.set(1);
        shown.set(0);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      for (const control of controls) control.stop();
    };
  }, [open, reducedMotion, capsuleRef, capsuleOpacity, across, down, shown, listOpacity]);

  useEffect(() => () => capsuleOpacity.set(1), [capsuleOpacity]);

  // After motion's frame, not during it, or the glass would trail the list by a frame.
  const redrawGlass = () => queueMicrotask(() => glassRef.current?.dispatchEvent(new Event('glass-measure')));
  useMotionValueEvent(width, 'change', redrawGlass);
  useMotionValueEvent(height, 'change', redrawGlass);

  return (
    <motion.div ref={frameRef} className="relative" style={{ opacity: shown }}>
      <MotionGlassPill ref={glassRef} placement="panel" data-glass-skip="" className="absolute! shadow-lg" style={{ left, top, width, height, borderRadius }} />
      <motion.div data-glass-skip="" className="relative" style={{ opacity: listOpacity, clipPath }}>
        <Choices options={options} />
      </motion.div>
    </motion.div>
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
