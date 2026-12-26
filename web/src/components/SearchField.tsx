import { useRef, type ComponentProps, type Ref } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface SearchFieldProps extends Omit<ComponentProps<typeof Input>, 'type' | 'value' | 'onChange' | 'ref'> {
  ref?: Ref<HTMLInputElement>;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
}

/** A capsule to search in, with a round button to empty it. The label is also the placeholder. */
export function SearchField({ ref, label, value, onValueChange, className, ...props }: SearchFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const empty = value === '';

  function clear(): void {
    onValueChange('');
    rootRef.current?.querySelector('input')?.focus();
  }

  return (
    <div ref={rootRef} className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        ref={ref}
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn('h-10 rounded-full border-transparent bg-foreground/5 pr-11 pl-10 dark:bg-foreground/8 [&::-webkit-search-cancel-button]:hidden', className)}
        {...props}
      />
      <button
        type="button"
        aria-label="Clear search"
        inert={empty}
        onClick={clear}
        className={cn(
          'absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-full text-foreground/70 outline-none transition-[opacity,scale] duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none',
          empty && 'scale-75 opacity-0',
        )}
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-foreground/10">
          <X className="size-3.5 stroke-[2.5]" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}
