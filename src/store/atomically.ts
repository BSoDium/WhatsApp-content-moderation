import { getOrm } from './db.ts';
import { holdControlEvents } from './events.ts';

/**
 * Runs several store writes as one transaction: if any of them throws, none
 * is kept. Control events wait until it is over, because a listener may write
 * too, and its write must not be rolled back with this one. Not reentrant.
 */
export function atomically<T>(run: () => T): T {
  return holdControlEvents(() => getOrm().transaction(run));
}
