import { Cloud, HardDrive } from 'lucide-react';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { FLOATING_CARD } from '@/lib/floatingCard';
import { sourceDetails, sourceLabel } from '@/lib/modelSource';
import type { ModelSource } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FieldNote } from './FieldNote';

/** Where a verdict came from, in a word or two. Opens to the exact model and, for a fallback, why the API wasn't used. */
export function ModelSourceLabel({ source, className }: { source: ModelSource; className?: string }) {
  const Icon = source.backend === 'ollama' ? HardDrive : Cloud;
  const label = sourceLabel(source);
  const { model, facts } = sourceDetails(source);

  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          'relative flex max-w-full min-w-0 cursor-pointer items-center gap-1 rounded-sm text-xs text-muted-foreground outline-none after:absolute after:-inset-x-1.5 after:-inset-y-1 hover:text-foreground focus-visible:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:after:-inset-y-3.5 data-[state=open]:text-foreground',
          className,
        )}
        aria-label={`Judged by ${label}`}
        title={model}
      >
        <Icon className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} hideWhenDetached aria-label="Which model judged this message" className={cn('w-72 max-w-[calc(100vw-2rem)]', FLOATING_CARD)}>
        <div className="flex flex-col gap-0.5">
          <p className="text-xs text-muted-foreground">Judged by</p>
          <PopoverTitle className="break-words">{model}</PopoverTitle>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          {facts.map(({ label: name, value }) => (
            <div key={name} className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {source.fallbackError !== null && (
          <FieldNote tone="caution">
            The API gave no usable answer
            <p className="text-xs leading-4 break-words text-muted-foreground">{source.fallbackError}</p>
          </FieldNote>
        )}
      </PopoverContent>
    </Popover>
  );
}
