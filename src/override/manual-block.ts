import { createLogger } from '../cli/logger.ts';
import { withContactLock } from '../pipeline/contact-lock.ts';
import { runSyncBlock } from '../pipeline/sync-block.ts';
import { createBlock, getActiveBlock, setUnblockAt } from '../store/blocks.ts';
import { emitControlEvent } from '../store/events.ts';

export type ManualBlockOutcome = { ok: true } | { ok: false; error: string };

interface ManualBlockActions {
  block: (contactId: string) => Promise<unknown>;
  syncBlock?: (contactId: string) => Promise<void>;
}

const logger = createLogger('manual-block');

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Blocks a contact on the operator's request until `unblockAt`, or until
 * unblocked by hand when it is null. For a contact already blocked it only
 * moves the end of that block. Acts even in shadow mode and with escalation
 * off: both only hold back what the app decides by itself.
 *
 * As in maybeBlockContact, nothing is recorded until WhatsApp has confirmed.
 */
export function blockManually(contactId: string, unblockAt: number | null, { block, syncBlock }: ManualBlockActions): Promise<ManualBlockOutcome> {
  return withContactLock(contactId, async () => {
    if (getActiveBlock(contactId) && syncBlock) await runSyncBlock(contactId, syncBlock);

    const active = getActiveBlock(contactId);
    if (active && setUnblockAt(active.id, unblockAt)) {
      logger.info({ contactId, blockId: active.id, unblockAt }, 'end of the block changed by hand');
      emitControlEvent('roster');
      return { ok: true };
    }

    try {
      await block(contactId);
    } catch (err) {
      logger.error({ contactId, error: errorMessage(err) }, 'manual block failed');
      return { ok: false, error: errorMessage(err) };
    }
    try {
      createBlock(contactId, unblockAt);
    } catch (err) {
      logger.error({ contactId, error: errorMessage(err) }, 'contact was blocked on WhatsApp but the local block record failed to save; it will not end by itself');
      return { ok: false, error: 'Blocked on WhatsApp, but the end of the block could not be saved. It will not end by itself.' };
    }
    logger.info({ contactId, unblockAt }, 'contact blocked by hand');
    emitControlEvent('roster');
    return { ok: true };
  });
}
