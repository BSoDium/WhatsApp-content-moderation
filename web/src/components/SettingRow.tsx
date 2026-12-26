import type { ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';
import { BannerReveal } from './BannerReveal';

// Android-settings-style row: title/subtitle left, one control flush right — shared by toggles and read-only stats so the panel lines up on one grid.
interface SettingRowProps {
  title: string;
  description?: string;
  control?: ReactNode;
  // Too wide to share a line with the title on a phone, where it goes below the description.
  wideControl?: boolean;
  // A `FieldNote`, revealed under the description.
  note?: ReactNode;
  // Full width, under the title and description.
  children?: ReactNode;
}

export function SettingRow({ title, description, control, wideControl = false, note, children }: SettingRowProps) {
  return (
    <div className="py-3.5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6">
        <p className="font-medium leading-6">{title}</p>
        {/* h-6 matches the title's leading-6 line box, so the control centers on the title's own line rather than the combined title+description block. */}
        {control && <div className={cn('flex h-6 items-center', wideControl && 'max-sm:col-span-2 max-sm:row-start-3 max-sm:mt-3 max-sm:h-auto')}>{control}</div>}
        {/* On phones it runs under the control too, or a wide control would squeeze it into a sliver. */}
        {description && <p className={cn('col-span-2 mt-2 text-sm text-foreground/70 sm:mt-0.5', control && 'sm:col-span-1')}>{description}</p>}
      </div>
      <AnimatePresence initial={false}>
        {note && (
          <BannerReveal key="note" spacing="0.5rem">
            {note}
          </BannerReveal>
        )}
      </AnimatePresence>
      {children}
    </div>
  );
}
