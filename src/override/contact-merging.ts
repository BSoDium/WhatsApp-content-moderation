import { createLogger } from '../cli/logger.ts';
import { withContactLock } from '../pipeline/contact-lock.ts';
import { runSyncBlock } from '../pipeline/sync-block.ts';
import { getActiveBlock } from '../store/blocks.ts';
import { numbersOf, personOf } from '../store/contact-links.ts';
import { mergeContacts, separateNumber } from '../store/contact-merge.ts';

export type MergeOutcome = { ok: true; numbers: string[] } | { ok: false; reason: 'refused' | 'failed'; error: string };

interface MergingActions {
  /** Blocks every number of a contact on WhatsApp. */
  block: (contactId: string) => Promise<unknown>;
  syncBlock?: (contactId: string) => Promise<void>;
  isPaused: (contactId: string) => boolean;
  pause: (contactId: string) => Promise<unknown>;
  resume: (contactId: string) => Promise<unknown>;
}

const logger = createLogger('contact-merging');

// Always in the same order, so two requests about the same pair can't wait for each other.
function withBothLocks<T>(ids: [string, string], run: () => Promise<T>): Promise<T> {
  const [first, second] = [...ids].sort();
  return withContactLock(first, () => withContactLock(second, run));
}

/**
 * Merges and separates the numbers of one person, on the operator's request
 * only. A block covers the whole person, so merging someone blocked with
 * someone who isn't blocks the other number on WhatsApp first, and is given up
 * when that fails.
 */
export function createContactMerging({ block, syncBlock, isPaused, pause, resume }: MergingActions) {
  async function merge(contactId: string, otherContactId: string): Promise<MergeOutcome> {
    const ids: [string, string] = [personOf(contactId), personOf(otherContactId)];
    const [personId, otherId] = ids;
    if (personId === otherId) return { ok: false, reason: 'refused', error: 'These are already the same contact' };

    return withBothLocks(ids, async () => {
      // Another request may have merged either of them while this one waited.
      if (personOf(personId) !== personId || personOf(otherId) !== otherId) return { ok: false, reason: 'refused', error: 'One of these contacts was just merged. Try again.' };

      for (const id of ids) if (syncBlock && getActiveBlock(id)) await runSyncBlock(id, syncBlock);
      const unblocked = ids.filter((id) => !getActiveBlock(id));
      if (unblocked.length === 1) {
        try {
          await block(unblocked[0]);
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          logger.error({ contactId: unblocked[0], error }, 'could not block the other number; contacts left separate');
          return { ok: false, reason: 'failed', error: `One of them is blocked, and blocking the other failed: ${error}` };
        }
      }
      mergeContacts(personId, otherId);
      // A pause left behind would silently come back once the number is separated.
      if (isPaused(otherId)) await resume(otherId);
      logger.info({ contactId: personId, merged: otherId }, 'contacts merged');
      return { ok: true, numbers: numbersOf(personId) };
    });
  }

  async function separate(number: string): Promise<MergeOutcome> {
    const personId = personOf(number);
    if (personId === number) return { ok: false, reason: 'refused', error: 'This number is not merged into another contact' };

    return withBothLocks([personId, number], async () => {
      separateNumber(number);
      if (isPaused(personId)) await pause(number);
      logger.info({ contactId: personId, separated: number }, 'number separated from its contact');
      return { ok: true, numbers: numbersOf(personId) };
    });
  }

  return { merge, separate };
}
