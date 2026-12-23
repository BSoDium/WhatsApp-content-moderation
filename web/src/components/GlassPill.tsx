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
  // Light that follows the cursor redraws every pill on every mouse move, anywhere on the page.
  cursorLight: false,
  borderColor: '#000000',
  borderAlpha: 0.08,
  dark: { tint: 0.62, tintColor: '#2a2a2a', borderColor: '#ffffff', borderAlpha: 0.3 },
};
const GLASS = {
  // Over blank page the bend reaches past the glass and drags in smudges of the text and colours around it.
  resting: { tint: 0.6, blur: 0, optics: { ...OPTICS, refraction: 0, mirror: 0 } },
  floating: { tint: 0.6, blur: 3, optics: OPTICS },
  // A panel's rim is as deep as a pill is tall, which frames the contents: bend only at the very edge.
  panel: { tint: 0.82, blur: 12, optics: { ...OPTICS, inner: 0, bendCurve: 12, bendDepth: 0.4 } },
};

const NO_WEBGL_PANEL = 'bg-white/90 dark:bg-neutral-900/90';
const NO_WEBGL_LOOK = 'border border-black/10 bg-white/60 shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-white/10';

interface GlassPillProps extends ComponentProps<'div'> {
  // Where the glass is: on blank page, over content that scrolls, or grown into a panel of text over the page.
  placement?: keyof typeof GLASS;
}

/** A pill of clear glass, relit so that it stays bright on this app's flat white and near-black pages. */
export function GlassPill({ className, children, placement = 'resting', ...props }: GlassPillProps) {
  return (
    <div data-glass-host="" className={cn('relative inline-flex items-center rounded-full', NO_WEBGL_LOOK, placement === 'panel' && NO_WEBGL_PANEL, className)} {...props}>
      {/* Glass that swells outgrows what is nested in it, and floods with light on a press, which hides white text in dark mode. */}
      <GlassLayer {...GLASS[placement]} swell={false} />
      {children}
    </div>
  );
}
