import { ToggleGroup } from 'radix-ui';
import { GlassPill } from '@/components/GlassPill';
import { GlassLens } from '@/components/liquid-glass/glass-lens';
import { keepLensDown, LENS_BAR, LENS_HIGHLIGHT } from '@/lib/lensBar';
import { useSolidGlass, watchGlassAnimation } from '@/lib/solidGlass';
import { useElementSize } from '@/lib/useElementSize';
import { cn } from '@/lib/utils';

interface SegmentedChoiceProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  className?: string;
  onValueChange: (value: string) => void;
}

/** A few choices side by side, for one important enough to see them all, in the glass of the app's tabs. Arrow keys only move the focus, so passing over a choice doesn't make it. */
export function SegmentedChoice({ label, value, options, disabled, className, onValueChange }: SegmentedChoiceProps) {
  const solid = useSolidGlass();
  const [barRef, barSize] = useElementSize();

  return (
    <ToggleGroup.Root
      ref={barRef}
      asChild
      type="single"
      value={value}
      disabled={disabled}
      aria-label={label}
      // Pressing the current choice again would clear it.
      onValueChange={(next) => {
        if (next === '') return;
        watchGlassAnimation();
        onValueChange(next);
      }}
    >
      <GlassPill placement="control" className={cn(LENS_BAR, 'grid h-12 w-full auto-cols-fr grid-flow-col items-stretch p-1 sm:h-11', className)}>
        {/* Its value carries the width too: the lens only looks up its place again when the value changes. */}
        <GlassLens value={`${value} ${barSize?.width}`} orientation="horizontal" disabled={solid} />
        {options.map((option) => (
          <ToggleGroup.Item
            key={option.value}
            value={option.value}
            className={cn(
              'group/choice relative inline-flex cursor-pointer items-center justify-center rounded-full px-3 text-sm font-semibold whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-ring',
              'transition-[background-color,color] duration-200 [[data-glass-moving]_&]:transition-none',
              option.value === value ? 'text-foreground' : 'text-foreground/70 hover:bg-foreground/3 hover:text-foreground dark:hover:bg-foreground/6',
            )}
            onPointerDown={(event) => {
              if (option.value !== value) keepLensDown(event.pointerId);
            }}
          >
            {option.value === value && <span aria-hidden="true" data-glass-highlight="" className={LENS_HIGHLIGHT} />}
            <span className="relative z-20 transition-[scale] duration-200 group-active/choice:scale-95 motion-reduce:group-active/choice:scale-100">{option.label}</span>
          </ToggleGroup.Item>
        ))}
      </GlassPill>
    </ToggleGroup.Root>
  );
}
