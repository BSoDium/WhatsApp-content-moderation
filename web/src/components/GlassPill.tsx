import type { ComponentProps } from 'react';
import { GlassLayer } from '@/components/liquid-glass/glass-layer';
import { CLEAR_DARK, CLEAR_OPTICS, PANEL_GLASS } from '@/lib/glassLook';
import { useSolidGlass } from '@/lib/solidGlass';
import { cn } from '@/lib/utils';

const GLASS = {
  // Over blank page the bend reaches past the glass and drags in smudges of the text and colours around it.
  resting: { tint: 0.6, blur: 0, optics: { ...CLEAR_OPTICS, refraction: 0, dark: CLEAR_DARK } },
  // On a card, the grey behind it would make it duller than the fields beside it.
  control: { tint: 0.95, blur: 0, optics: { ...CLEAR_OPTICS, refraction: 0, dark: { ...CLEAR_DARK, tint: 0.95 } } },
  floating: { tint: 0.72, blur: 6, optics: { ...CLEAR_OPTICS, saturation: 1.4, bendCurve: 12, bendDepth: 0.7, dark: CLEAR_DARK } },
  panel: PANEL_GLASS,
};

// Glass on the page looks past the layers that slide over it, so a pill on such a layer would show the page hidden beneath. This keeps it to its own layer. A pill can carry the mark itself, to stay out of the glass it floats over.
const COVERING_LAYER = '[data-glass-skip]:not([data-glass-host])';

const NO_WEBGL_PANEL = 'bg-white/90 dark:bg-neutral-900/90';
const NO_WEBGL_LOOK = 'border border-black/10 bg-white/60 shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-white/10';
const SOLID_LOOK = 'border border-black/10 bg-white shadow-xs dark:border-white/15 dark:bg-[#1c1c1e]';

interface GlassPillProps extends ComponentProps<'div'> {
  // Where the glass is: on blank page, under a control in a card, over content that scrolls, or grown into a panel of text over the page.
  placement?: keyof typeof GLASS;
}

/** A pill of clear glass, relit so that it stays bright on this app's flat white and near-black pages. */
export function GlassPill({ className, children, placement = 'resting', ...props }: GlassPillProps) {
  const solid = useSolidGlass();
  return (
    <div data-glass-host="" className={cn('relative inline-flex items-center rounded-full', solid ? SOLID_LOOK : [NO_WEBGL_LOOK, placement === 'panel' && NO_WEBGL_PANEL], className)} {...props}>
      {/* Glass that swells outgrows what is nested in it, and floods with light on a press, which hides white text in dark mode. */}
      <GlassLayer {...GLASS[placement]} backdrop={COVERING_LAYER} swell={false} disabled={solid} />
      {children}
    </div>
  );
}
