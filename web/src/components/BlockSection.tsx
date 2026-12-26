import { useRef, useState, type ComponentProps } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { formatTimestamp } from '@/lib/activity';
import { BLOCK_PRESETS, daysFrom, NO_END_LABEL } from '@/lib/blockEnd';
import type { BlockState } from '@/lib/types';
import { useElementSize } from '@/lib/useElementSize';
import { cn } from '@/lib/utils';
import { BlockMenu } from './BlockMenu';
import { BlockUntilForm } from './BlockUntilForm';
import { GlassActionPill } from './GlassActionPill';
import { PillButton } from './PillButton';
import { SettingRow } from './SettingRow';

interface BlockSectionProps {
  block: BlockState | null;
  // False for the operator's own account, which WhatsApp can't block.
  canBlock: boolean;
  onBlock: (unblockAt: number | null) => Promise<void>;
  onUnblock: () => Promise<void>;
}

const RESIZE_S = 0.25;
const FADE_IN = 'animate-in fade-in-0 duration-250 motion-reduce:animate-none';

function describe(block: BlockState | null): string {
  if (block) return block.unblockAt === null ? 'No end date. Lasts until you unblock.' : `Until ${formatTimestamp(block.unblockAt)}`;
  return 'Choose for how long.';
}

/** Whether a contact is blocked, and one-tap ways to change that. */
export function BlockSection({ block, canBlock, onBlock, onUnblock }: BlockSectionProps) {
  const [pending, setPending] = useState(false);
  const [choicesRef, choicesSize] = useElementSize();
  const reduceMotion = useReducedMotion();

  async function run(action: () => Promise<void>): Promise<void> {
    setPending(true);
    try {
      await action();
    } finally {
      setPending(false);
    }
  }

  const blockUntil = (unblockAt: number | null) => run(() => onBlock(unblockAt));

  return (
    <section aria-label="Block" className="rounded-2xl bg-group px-4">
      <SettingRow
        title={block ? 'Blocked' : 'Block now'}
        description={describe(block)}
        control={
          block ? (
            <div className={cn('flex', FADE_IN)}>
              <GlassActionPill disabled={pending} onClick={() => run(onUnblock)}>
                Unblock
              </GlassActionPill>
            </div>
          ) : null
        }
      />
      {canBlock && (
        <motion.div initial={false} animate={{ height: choicesSize?.height ?? 'auto' }} transition={{ duration: reduceMotion ? 0 : RESIZE_S, ease: 'easeOut' }}>
          <div ref={choicesRef} className="@container pb-4">
            {block ? (
              <div key="blocked" className={FADE_IN}>
                <BlockMenu title="Change the end" align="start" current={block} onBlock={blockUntil} trigger={<Choice disabled={pending}>Change end…</Choice>} />
              </div>
            ) : (
              <BlockChoices key="choices" pending={pending} onBlock={(unblockAt) => void blockUntil(unblockAt)} />
            )}
          </div>
        </motion.div>
      )}
    </section>
  );
}

// Two full rows where the five don't fit on one, rather than one left over on a line of its own.
function BlockChoices({ pending, onBlock }: { pending: boolean; onBlock: (unblockAt: number | null) => void }) {
  const [dateOpen, setDateOpen] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  return (
    <div className={cn('grid grid-cols-6 gap-2 @min-[26rem]:flex', FADE_IN)}>
      {BLOCK_PRESETS.map(({ label, days }) => (
        <Choice key={label} className="col-span-2" aria-label={`Block for ${label}`} disabled={pending} onClick={() => onBlock(daysFrom(Date.now(), days))}>
          {label}
        </Choice>
      ))}
      <Popover open={dateOpen} onOpenChange={setDateOpen}>
        <PopoverTrigger asChild>
          <Choice className="col-span-3" aria-label="Block until a date" disabled={pending}>
            Until…
          </Choice>
        </PopoverTrigger>
        <PopoverContent
          ref={formRef}
          align="start"
          collisionPadding={16}
          aria-label="Block until a date"
          className="rounded-2xl p-3"
          // Focus on the first field would mark its month as if it were being edited.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            formRef.current?.focus();
          }}
        >
          <PopoverTitle className="px-0.5">Block until</PopoverTitle>
          <BlockUntilForm
            submitLabel="Block until then"
            onSubmit={(unblockAt) => {
              setDateOpen(false);
              onBlock(unblockAt);
            }}
          />
        </PopoverContent>
      </Popover>
      <Choice className="col-span-3" aria-label="Block with no end date" disabled={pending} onClick={() => onBlock(null)}>
        {NO_END_LABEL}
      </Choice>
    </div>
  );
}

function Choice({ className, ...props }: ComponentProps<typeof PillButton>) {
  return <PillButton className={cn('h-9 after:-inset-1 @min-[26rem]:h-8', className)} {...props} />;
}
