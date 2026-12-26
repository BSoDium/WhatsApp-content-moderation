import type { CSSProperties } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectLabel, SelectList, SelectTrigger, SelectValue } from '@ui-sdk/react/select';
import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from '@/components/liquid-glass/glass-popup';
import { CHOICE_CAPSULE } from '@/lib/choiceCapsule';
import { useSolidGlass, watchGlassAnimation } from '@/lib/solidGlass';
import { cn } from '@/lib/utils';

// Covers the kit's glass inside the capsule, which takes no settings here: its shading draws a second, pressed-in edge on white. What stays visible is the glass that leaves it.
const CAPSULE_OVER_GLASS = 'isolate after:absolute after:-inset-px after:-z-1 after:rounded-full after:border after:border-black/10 after:bg-white dark:after:border-white/15 dark:after:bg-[#2c2c2e]';
const SOLID_LIST = 'border border-black/10 bg-white shadow-xl dark:border-white/15 dark:bg-[#1c1c1e]';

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

/** A capsule whose list swells out of it as one body of glass. Built on the kit's popup, because the kit's own select is a tall form field with its label above. */
export function GlassSelect({ label, value, options, disabled, describedBy, align = 'end', className, onValueChange }: GlassSelectProps) {
  const popup = useGlassPopup();
  const solid = useSolidGlass();

  return (
    <Select
      value={value}
      disabled={disabled}
      onOpenChange={() => watchGlassAnimation()}
      onValueChange={(next: string | null) => {
        if (next !== null && next !== value) onValueChange(next);
      }}
    >
      <SelectLabel className="sr-only">{label}</SelectLabel>
      {/* `data-glass-fill`: the glass takes the capsule's own colour, and the list follows it, nearly opaque. */}
      <SelectTrigger data-glass-host="" data-glass-fill="" aria-describedby={describedBy} className={cn(CHOICE_CAPSULE, !solid && CAPSULE_OVER_GLASS, className)}>
        {!solid && <GlassPopupAnchor popup={popup} />}
        <SelectValue className="min-w-0 truncate">{options.find((option) => option.value === value)?.label}</SelectValue>
        <ChevronsUpDown className="size-3.5 shrink-0 stroke-[2.4] text-foreground/60" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent
        data-glass-popup=""
        data-glass-skip=""
        align={align}
        sideOffset={8}
        collisionPadding={16}
        className={cn('max-w-[min(20rem,calc(100vw-2rem))] min-w-(--anchor-width) rounded-3xl p-1.5 text-sm text-foreground outline-none', solid && SOLID_LIST)}
      >
        {!solid && <GlassPopupSurface popup={popup} />}
        <SelectList className="max-h-72 overflow-y-auto overscroll-contain rounded-[18px] outline-none">
          {options.map((option, i) => (
            <SelectItem
              key={option.value}
              value={option.value}
              label={option.label}
              style={{ '--glass-i': i } as CSSProperties}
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
      </SelectContent>
    </Select>
  );
}
