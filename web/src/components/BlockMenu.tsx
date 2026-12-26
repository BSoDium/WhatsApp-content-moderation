import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { BLOCK_PRESETS, daysFrom, describeEnd, NO_END_LABEL } from '@/lib/blockEnd';
import { FLOATING_SURFACE } from '@/lib/floatingCard';
import { cn } from '@/lib/utils';
import { BlockUntilForm } from './BlockUntilForm';

interface BlockMenuProps {
  title: string;
  // The button that opens it.
  trigger: ReactNode;
  // Set when the contact is already blocked and only the end is being changed.
  current?: { unblockAt: number | null };
  align?: 'start' | 'center' | 'end';
  onBlock: (unblockAt: number | null) => void;
}

/** Every way to end a block: after a few days, never, or at a chosen time. */
export function BlockMenu({ title, trigger, current, align = 'end', onBlock }: BlockMenuProps) {
  const [open, setOpen] = useState(false);

  function choose(unblockAt: number | null): void {
    setOpen(false);
    onBlock(unblockAt);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      {/* React bubbles these clicks to whatever holds the trigger, and a contact row opens on click. */}
      <PopoverContent align={align} collisionPadding={16} aria-label={title} className={cn('gap-1 rounded-2xl p-2', FLOATING_SURFACE)} onClick={(event) => event.stopPropagation()}>
        <PopoverTitle className="truncate px-2.5 pt-1 pb-0.5 text-muted-foreground">{title}</PopoverTitle>
        <BlockMenuOptions current={current} onChoose={choose} />
      </PopoverContent>
    </Popover>
  );
}

// Mounted with the menu, so its times count from when it was opened.
function BlockMenuOptions({ current, onChoose }: { current: BlockMenuProps['current']; onChoose: (unblockAt: number | null) => void }) {
  const [openedAt] = useState(() => Date.now());

  return (
    <>
      {BLOCK_PRESETS.map(({ label, days }) => (
        <Button key={label} variant="ghost" className="h-9 justify-between rounded-lg px-2.5" onClick={() => onChoose(daysFrom(Date.now(), days))}>
          {label}
          <span className="font-normal text-muted-foreground tabular-nums">{describeEnd(daysFrom(openedAt, days), openedAt)}</span>
        </Button>
      ))}
      {current?.unblockAt !== null && (
        <Button variant="ghost" className="h-9 justify-start rounded-lg px-2.5" onClick={() => onChoose(null)}>
          {NO_END_LABEL}
        </Button>
      )}
      <Separator className="my-1" />
      <div className="flex flex-col gap-2 px-2 pt-1 pb-1.5">
        <p className="px-0.5 font-medium text-muted-foreground">Or pick a date</p>
        <BlockUntilForm currentEnd={current?.unblockAt} submitLabel={current ? 'Change end' : 'Block until then'} onSubmit={onChoose} />
      </div>
    </>
  );
}
