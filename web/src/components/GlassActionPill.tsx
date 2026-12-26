import type { ComponentProps } from 'react';
import { GlassLayer, GlassSwap, type GlassOptics } from '@/components/liquid-glass/glass-layer';
import { useSolidGlass } from '@/lib/solidGlass';
import { cn } from '@/lib/utils';

// One flat colour: the kit's lighting and bevel each draw a second edge inside a solid button.
const OPTICS: GlassOptics = { light: 0, rim: 0, fresnel: 0, inner: 0, reflection: 0, caustic: 0, bevel: 0.05, cursorLight: false, shadow: 0.5, shadowSoftness: 0.8, shadowOffset: 0.5, shadowFlush: true };
// Nothing to press, so nothing that floats.
const IDLE_OPTICS: GlassOptics = { ...OPTICS, shadow: 0 };

interface GlassActionPillProps extends ComponentProps<'button'> {
  // Its label is reporting on its own press (Saving…, Saved): it keeps its colour, although it can't be pressed.
  answering?: boolean;
}

/** The main action of a view (Save, Unblock): a solid capsule of glass that swells under the pointer, and a quiet grey one while there is nothing to press. A label that changes comes in letter by letter. */
export function GlassActionPill({ className, children, type = 'button', disabled = false, answering = false, ...props }: GlassActionPillProps) {
  const solid = useSolidGlass();
  const idle = disabled && !answering;
  return (
    <button
      type={type}
      disabled={disabled || answering}
      data-glass-host=""
      className={cn(
        'relative inline-flex h-9 min-w-20 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold whitespace-nowrap text-primary-foreground transition-[color] duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed',
        idle && 'bg-foreground/8 text-foreground/45',
        solid && 'transition-colors enabled:hover:bg-primary/85',
        className,
      )}
      {...props}
    >
      <GlassLayer material="tinted" optics={idle ? IDLE_OPTICS : OPTICS} disabled={solid} />
      <GlassSwap>{children}</GlassSwap>
    </button>
  );
}
