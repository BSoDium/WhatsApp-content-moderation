import type { ComponentProps } from 'react';
import { GlassLayer, type GlassOptics } from '@/components/liquid-glass/glass-layer';
import { cn } from '@/lib/utils';

// The kit lights glass by darkening it from the top and adding highlights below. On a white page the highlights clip and only the darkening is left, which reads as a grey, pressed-in pill.
const OPTICS: GlassOptics = {
  reflection: 0,
  caustic: 0,
  fresnel: 0,
  inner: 0.25,
  saturation: 1.5,
  shadow: 0.4,
  shadowSoftness: 1.3,
  shadowOffset: 0.6,
  shadowFlush: true,
  borderColor: '#000000',
  borderAlpha: 0.08,
  dark: { tint: 0.62, tintColor: '#2a2a2a', borderColor: '#ffffff', borderAlpha: 0.3 },
};
const TINT = 0.6;
const FROST_PX = 3;

const NO_WEBGL_LOOK = 'border border-black/10 bg-white/60 shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-white/10';

/** A pill of clear glass, relit so that it stays bright on this app's flat white and near-black pages. */
export function GlassPill({ className, children, ...props }: ComponentProps<'div'>) {
  return (
    <div data-glass-host="" className={cn('relative inline-flex items-center rounded-full', NO_WEBGL_LOOK, className)} {...props}>
      {/* Glass that swells outgrows what is nested in it, and floods with light on a press, which hides white text in dark mode. */}
      <GlassLayer tint={TINT} blur={FROST_PX} optics={OPTICS} swell={false} />
      {children}
    </div>
  );
}
