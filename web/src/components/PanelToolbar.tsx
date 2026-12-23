import { Activity, FileText, Settings, Users, type LucideIcon } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { GlassPill } from '@/components/GlassPill';
import { GlassLens } from '@/components/liquid-glass/glass-lens';
import { cn } from '@/lib/utils';
import type { PanelName } from '@/lib/urlState';

const CONTACTS = 'contacts';

interface PanelToolbarProps {
  // Floating over the contact list on phones: icons above labels, like a native tab bar.
  floating: boolean;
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

/** The kit raises a second lens under a press held on an unselected tab. Ending that press for it leaves only the lens that travels there on the click. */
function keepLensDown(pointerId: number): void {
  window.dispatchEvent(new PointerEvent('pointercancel', { pointerId }));
}

export function PanelToolbar({ floating, openPanel, onSelect }: PanelToolbarProps) {
  const selected = openPanel ?? CONTACTS;

  return (
    <Tabs.Root value={selected} activationMode="manual">
      <Tabs.List asChild aria-label="Control panels">
        {/* The second canvas is the lens. It takes no optics, and the kit's shading makes it darker than the bar it slides over. */}
        <GlassPill placement={floating ? 'floating' : 'resting'} className="isolate gap-0.5 p-1 [&>canvas~canvas]:transition-[filter] [&>canvas~canvas]:duration-200 data-glass-traveling:[&>canvas~canvas]:brightness-110 dark:data-glass-traveling:[&>canvas~canvas]:brightness-135">
          <GlassLens value={selected} orientation="horizontal" />
          {TABS.map(({ name, label, icon: Icon }) => (
            <Tabs.Trigger
              key={name}
              value={name}
              // The pages are rendered by the app, outside this Tabs.Root, so the ids Radix would point at don't exist.
              aria-controls={undefined}
              className={cn(
                'relative inline-flex cursor-pointer items-center justify-center rounded-full whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-ring',
                'transition-[background-color,color,scale] duration-200 active:scale-95 motion-reduce:active:scale-100 [[data-glass-moving]_&]:transition-none',
                floating ? 'h-13 w-18 flex-col gap-0.5 text-[11px] font-medium' : 'h-9 gap-2 px-4 text-sm font-semibold @max-[42rem]/header:px-3',
                name === selected ? 'text-foreground' : 'text-foreground/70 hover:bg-foreground/3 dark:hover:bg-foreground/6 hover:text-foreground',
              )}
              onPointerDown={(event) => {
                if (name !== selected) keepLensDown(event.pointerId);
              }}
              onClick={() => {
                if (name !== selected) onSelect(name === CONTACTS ? null : name);
              }}
            >
              {name === selected && (
                <span
                  aria-hidden="true"
                  data-glass-highlight=""
                  className="absolute inset-0 rounded-full bg-[#ededef] dark:bg-neutral-600 [[data-glass-moving]_&]:opacity-0"
                />
              )}
              <Icon aria-hidden="true" className={cn('relative z-20 shrink-0', floating ? 'size-5.5' : 'size-4 @max-[42rem]/header:hidden')} />
              <span className="relative z-20">{label}</span>
            </Tabs.Trigger>
          ))}
        </GlassPill>
      </Tabs.List>
    </Tabs.Root>
  );
}
