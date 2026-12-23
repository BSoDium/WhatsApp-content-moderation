import { createLogger } from '../cli/logger.ts';

const logger = createLogger('sync-block');

// Longest a block resync may hold up its caller before it carries on with the record as it stands.
const SYNC_TIMEOUT_MS = 10 * 1000;

/** Lets `syncBlock` close a stale block record. Fails open: a resync that throws or hangs is logged and skipped. */
export async function runSyncBlock(contactId: string, syncBlock: (contactId: string) => Promise<void>): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${SYNC_TIMEOUT_MS} ms`)), SYNC_TIMEOUT_MS);
  });
  try {
    await Promise.race([syncBlock(contactId), timeout]);
  } catch (err) {
    logger.warn({ contactId, error: err instanceof Error ? err.message : String(err) }, 'block resync failed; carrying on with the block record as it stands');
  } finally {
    clearTimeout(timer);
  }
}
