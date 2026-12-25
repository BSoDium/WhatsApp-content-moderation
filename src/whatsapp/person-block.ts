import { createLogger } from '../cli/logger.ts';
import { numbersOf } from '../store/contact-links.ts';

const logger = createLogger('person-block');

type NumberAction = (jid: string) => Promise<unknown>;

async function runOnNumbers(contactId: string, action: NumberAction): Promise<{ done: number; errors: unknown[] }> {
  const errors: unknown[] = [];
  const numbers = numbersOf(contactId);
  for (const jid of numbers) {
    try {
      await action(jid);
    } catch (err) {
      errors.push(err);
      if (numbers.length > 1) logger.error({ contactId, jid, error: err instanceof Error ? err.message : String(err) }, 'could not block or unblock one of the numbers of a merged contact');
    }
  }
  return { done: numbers.length - errors.length, errors };
}

/** Blocks every number of a person. One success is enough to count as blocked: with no record of it, that number would never be unblocked. */
export async function blockPerson(contactId: string, block: NumberAction): Promise<void> {
  const { done, errors } = await runOnNumbers(contactId, block);
  if (done === 0) throw errors[0];
}

/** Unblocks every number of a person. Fails if any is left blocked, so that it is tried again. */
export async function unblockPerson(contactId: string, unblock: NumberAction): Promise<void> {
  const { errors } = await runOnNumbers(contactId, unblock);
  if (errors.length > 0) throw errors[0];
}
