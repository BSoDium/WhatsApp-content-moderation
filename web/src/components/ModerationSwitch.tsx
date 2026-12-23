import { useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface ModerationSwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => Promise<void>;
}

const TRACK = 'data-[size=default]:h-[22px] data-[size=default]:w-[50px] data-checked:bg-active data-unchecked:bg-foreground/20 dark:data-unchecked:bg-foreground/20';
const THUMB =
  '*:data-[slot=switch-thumb]:h-[18px]! *:data-[slot=switch-thumb]:w-[29px]! *:data-[slot=switch-thumb]:bg-white! *:data-[slot=switch-thumb]:duration-200 *:data-[slot=switch-thumb]:data-checked:translate-x-[18px]! *:data-[slot=switch-thumb]:data-unchecked:translate-x-px!';

/**
 * `GlassSwitch`'s shape and colour in plain CSS. A glass switch owns a canvas
 * and captures touches that start on it, so one per contact would be costly to
 * draw and would stop the list from scrolling under the thumb.
 */
export function ModerationSwitch({ label, checked, disabled, onCheckedChange }: ModerationSwitchProps) {
  // Shown until the save settles, then dropped, so a refused change slides back to what the server holds.
  const [requested, setRequested] = useState<boolean | null>(null);

  async function handleChange(next: boolean): Promise<void> {
    setRequested(next);
    try {
      await onCheckedChange(next);
    } finally {
      setRequested(null);
    }
  }

  return (
    <Switch
      aria-label={label}
      title={label}
      checked={requested ?? checked}
      disabled={disabled}
      aria-busy={requested !== null}
      onCheckedChange={(next) => {
        if (requested === null) void handleChange(next);
      }}
      onClick={(event) => event.stopPropagation()}
      className={cn('cursor-pointer', TRACK, THUMB)}
    />
  );
}
