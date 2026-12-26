import { useState } from 'react';
import { Activity, FileText, Settings, Users, type LucideIcon } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { GlassPill } from '@/components/GlassPill';
import { GlassLens } from '@/components/liquid-glass/glass-lens';
import { useSolidGlass, watchGlassAnimation } from '@/lib/solidGlass';
import { useElementSize } from '@/lib/useElementSize';
import { TITLE_BAR_MORPH } from '@/lib/paneMotion';
import { cn } from '@/lib/utils';
import type { PanelName } from '@/lib/urlState';

const CONTACTS = 'contacts';

interface PanelToolbarProps {
  // Floating over the contact list on phones, it has icons above labels, like a native tab bar. In an installed app's title bar it is a little slimmer, to stay level with the window buttons.
  placement: 'header' | 'title-bar' | 'floating';
  // Its tabs are changing size on the way into or out of the title bar.
  morphing?: boolean;
  // null = no panel is open, which selects the contact list.
  openPanel: PanelName | null;
  onSelect: (panel: PanelName | null) => void;
}

const TABS: { name: PanelName | typeof CONTACTS; label: string; icon: LucideIcon }[] = [
  { name: CONTACTS, label: 'Contacts', icon: Users },
  { name: 'settings', label: 'Settings', icon: Settings },
  { name: 'policy', label: 'Policy', icon: FileText },
  { name: 'activity', label: 'Activity', icon: Activity },
];

const TAB_SIZES = {
  header: 'h-9 px-4 text-sm font-semibold @max-[42rem]/header:px-3',
  'title-bar': 'h-8 px-3.5 text-sm font-semibold @max-[42rem]/header:px-3',
  floating: 'h-13 w-18 text-[11px] font-medium',
};
const CONTENT_LAYOUTS = {
  header: 'gap-2',
  'title-bar': 'gap-2',
  floating: 'flex-col gap-0.5',
};
const ICON_SIZES = {
  header: 'size-4 @max-[42rem]/header:hidden',
  'title-bar': 'size-4 @max-[42rem]/header:hidden',
  floating: 'size-5.5',
};

/** The kit raises a second lens under a press held on an unselected tab. Ending that press for it leaves only the lens that travels there on the click. */
function keepLensDown(pointerId: number): void {
  window.dispatchEvent(new PointerEvent('pointercancel', { pointerId }));
}

export function PanelToolbar({ placement, morphing = false, openPanel, onSelect }: PanelToolbarProps) {
  const solid = useSolidGlass();
  const selected = openPanel ?? CONTACTS;
  const [barRef, barSize] = useElementSize();
  const [lensWidth, setLensWidth] = useState(barSize?.width);
  // Each new width sends the lens to its tab again, which would be a flight on every frame of a change of size.
  if (!morphing && lensWidth !== barSize?.width) setLensWidth(barSize?.width);

  return (
    <Tabs.Root value={selected} activationMode="manual">
      <Tabs.List ref={barRef} asChild aria-label="Control panels">
        {/* The second canvas is the lens. It takes no optics, and the kit's shading makes it darker than the bar it slides over. The kit measures from the bar's outer edge but places the lens inside its border: the margin takes that pixel back, or the lens would land off the flat highlight that replaces it. */}
        <GlassPill placement={placement === 'floating' ? 'floating' : 'resting'} className={cn(TITLE_BAR_MORPH, placement === 'title-bar' ? 'p-[3px]' : 'p-1', 'isolate gap-0.5 [&>canvas~canvas]:-m-px [&>canvas~canvas]:transition-[filter] [&>canvas~canvas]:duration-200 data-glass-traveling:[&>canvas~canvas]:brightness-110 dark:data-glass-traveling:[&>canvas~canvas]:brightness-110')}>
          {/* The tabs gain or lose their icons while the pane around them is still moving, and a lens already on its way only looks up its destination again when its value changes. */}
          <GlassLens value={`${selected} ${lensWidth}`} orientation="horizontal" disabled={solid} />
          {TABS.map(({ name, label, icon: Icon }) => (
            <Tabs.Trigger
              key={name}
              value={name}
              // The pages are rendered by the app, outside this Tabs.Root, so the ids Radix would point at don't exist.
              aria-controls={undefined}
              className={cn(
                'group/tab relative inline-flex cursor-pointer items-center justify-center rounded-full whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-ring',
                'transition-[background-color,color] duration-200 [[data-glass-moving]_&]:transition-none',
                TITLE_BAR_MORPH,
                TAB_SIZES[placement],
                name === selected ? 'text-foreground' : 'text-foreground/70 hover:bg-foreground/3 dark:hover:bg-foreground/6 hover:text-foreground',
              )}
              onPointerDown={(event) => {
                if (name !== selected) keepLensDown(event.pointerId);
              }}
              onClick={() => {
                if (name === selected) return;
                watchGlassAnimation();
                onSelect(name === CONTACTS ? null : name);
              }}
            >
              {name === selected && (
                <span
                  aria-hidden="true"
                  data-glass-highlight=""
                  className="absolute inset-0 rounded-full bg-[#ededef] dark:bg-neutral-700 [[data-glass-moving]_&]:opacity-0"
                />
              )}
              {/* The press shrinks the contents, not the tab: the lens takes the tab's size on the click, while it would still be shrunk. */}
              <span className={cn('relative z-20 inline-flex items-center justify-center transition-[scale] duration-200 group-active/tab:scale-95 motion-reduce:group-active/tab:scale-100', CONTENT_LAYOUTS[placement])}>
                <Icon aria-hidden="true" className={cn('shrink-0', ICON_SIZES[placement])} />
                <span>{label}</span>
              </span>
            </Tabs.Trigger>
          ))}
        </GlassPill>
      </Tabs.List>
    </Tabs.Root>
  );
}
