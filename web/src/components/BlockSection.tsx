import { useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatTimestamp } from '@/lib/activity';
import { BLOCK_PRESETS, daysFrom, NO_END_LABEL } from '@/lib/blockEnd';
import type { BlockState } from '@/lib/types';
import { BlockMenu } from './BlockMenu';
import { BlockUntilForm } from './BlockUntilForm';
import { GlassActionPill } from './GlassActionPill';
import { PillButton } from './PillButton';
import { SettingRow } from './SettingRow';

interface BlockSectionProps {
  block: BlockState | null;
  // Whether strikes can block this contact without the operator.
  automatic: boolean;
  // False for the operator's own account, which WhatsApp can't block.
  canBlock: boolean;
  onBlock: (unblockAt: number | null) => Promise<void>;
  onUnblock: () => Promise<void>;
}

function describe(block: BlockState | null, automatic: boolean): string {
  if (block) return block.unblockAt === null ? 'No end date. Lasts until you unblock.' : `Until ${formatTimestamp(block.unblockAt)}`;
  return automatic ? 'Happens by itself when either strike counter reaches its limit. To block now, choose for how long.' : 'Strikes never block this contact. To block now, choose for how long.';
}

/** Whether a contact is blocked, and one-tap ways to change that. */
export function BlockSection({ block, automatic, canBlock, onBlock, onUnblock }: BlockSectionProps) {
  const [pending, setPending] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);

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
    <section aria-label="Block" className="rounded-xl border border-border bg-card px-4">
      <SettingRow
        title={block ? 'Blocked' : 'Block'}
        description={describe(block, automatic)}
        control={
          block ? (
            <GlassActionPill disabled={pending} onClick={() => run(onUnblock)}>
              Unblock
            </GlassActionPill>
          ) : (
            <span className="text-muted-foreground">Not blocked</span>
          )
        }
      />
      {canBlock && (
        <div className="flex flex-wrap gap-2 pb-4">
          {block ? (
            <BlockMenu title="Change the end" align="start" current={block} onBlock={blockUntil} trigger={<PillButton disabled={pending}>Change end…</PillButton>} />
          ) : (
            <>
              {BLOCK_PRESETS.map(({ label, days }) => (
                <PillButton key={label} aria-label={`Block for ${label}`} disabled={pending} onClick={() => blockUntil(daysFrom(Date.now(), days))}>
                  {label}
                </PillButton>
              ))}
              <Popover open={dateOpen} onOpenChange={setDateOpen}>
                <PopoverTrigger asChild>
                  <PillButton aria-label="Block until a date" disabled={pending}>
                    Until…
                  </PillButton>
                </PopoverTrigger>
                <PopoverContent align="start" collisionPadding={16} aria-label="Block until a date" className="rounded-2xl p-4">
                  <BlockUntilForm
                    submitLabel="Block until then"
                    onSubmit={(unblockAt) => {
                      setDateOpen(false);
                      void blockUntil(unblockAt);
                    }}
                  />
                </PopoverContent>
              </Popover>
              <PillButton aria-label="Block with no end date" disabled={pending} onClick={() => blockUntil(null)}>
                {NO_END_LABEL}
              </PillButton>
            </>
          )}
        </div>
      )}
    </section>
  );
}
