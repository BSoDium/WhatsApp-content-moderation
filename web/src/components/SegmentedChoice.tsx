import { ToggleGroup } from 'radix-ui';
import { cn } from '@/lib/utils';

interface SegmentedChoiceProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  className?: string;
  onValueChange: (value: string) => void;
}

/** A few choices side by side, for one important enough to see them all. Arrow keys only move the focus, so passing over a choice doesn't make it. */
export function SegmentedChoice({ label, value, options, disabled, className, onValueChange }: SegmentedChoiceProps) {
  const selected = options.findIndex((option) => option.value === value);

  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      disabled={disabled}
      aria-label={label}
      // Pressing the current choice again would clear it.
      onValueChange={(next) => next !== '' && onValueChange(next)}
      className={cn('relative grid h-11 w-full auto-cols-fr grid-flow-col rounded-full bg-foreground/8 p-[3px] sm:h-9', className)}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-[3px] left-[3px] rounded-full border border-black/10 bg-white shadow-xs transition-[translate] duration-350 ease-[cubic-bezier(0.3,1.35,0.5,1)] dark:border-white/15 dark:bg-[#48484a]"
        style={{ width: `calc((100% - 6px) / ${options.length})`, translate: `${selected * 100}% 0` }}
      />
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className="relative rounded-full px-3 text-sm font-semibold whitespace-nowrap text-foreground/70 transition-colors outline-none select-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=on]:text-foreground"
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
