import { createLogger } from '../cli/logger.ts';
import { listDestinations } from './destinations.ts';
import type { Destination } from './destinations.ts';
import type { AlertNotice, SendResult } from './ntfy.ts';

const FIRST_RETRY_MS = 30_000;
const LONGEST_RETRY_MS = 60 * 60 * 1000;
const GIVE_UP_AFTER_MS = 24 * 60 * 60 * 1000;

const logger = createLogger('notifier');

interface Attempt {
  accepted: number;
  failed: Set<string>;
}

async function deliver(notice: AlertNotice, destinations: Destination[]): Promise<Attempt> {
  const attempt: Attempt = { accepted: 0, failed: new Set() };
  await Promise.all(
    destinations.map(async ({ id, label, send }) => {
      const result = await send(notice);
      if (result.ok) {
        attempt.accepted += 1;
        return;
      }
      if ('gone' in result && result.gone) return;
      attempt.failed.add(id);
      logger.warn({ destination: label, error: result.error }, 'could not send a notification');
    }),
  );
  if (destinations.length > 0 && attempt.accepted === 0 && attempt.failed.size === 0) {
    logger.error('an alert reached nobody, because every subscribed device is gone');
  }
  return attempt;
}

/**
 * Sends notices to every destination in parallel. `notify` never throws and
 * fails only when nobody was reached, so that a caller retrying it can't repeat
 * a notice where it already arrived. Destinations missed while another one
 * accepted are retried here, until they accept or a newer notice makes this
 * one out of date.
 */
export function createNotifier({ list = listDestinations }: { list?: () => Destination[] } = {}) {
  let latest = 0;
  let retry: NodeJS.Timeout | undefined;

  function readDestinations(): Destination[] | undefined {
    try {
      return list();
    } catch (err) {
      logger.error({ error: err instanceof Error ? err.message : String(err) }, 'could not read where to send alerts');
      return undefined;
    }
  }

  function scheduleRetry(notice: AlertNotice, missed: Set<string>, turn: number, delayMs: number, waitedMs: number): void {
    if (waitedMs + delayMs > GIVE_UP_AFTER_MS) {
      logger.error({ missed: missed.size }, 'giving up on an alert that some destinations never accepted');
      return;
    }
    retry = setTimeout(async () => {
      // Read again, so a device that was turned off in the meantime is left alone.
      const destinations = readDestinations()?.filter(({ id }) => missed.has(id));
      const failed = destinations ? (await deliver(notice, destinations)).failed : missed;
      if (turn !== latest || failed.size === 0) return;
      scheduleRetry(notice, failed, turn, Math.min(delayMs * 2, LONGEST_RETRY_MS), waitedMs + delayMs);
    }, delayMs);
    retry.unref();
  }

  return {
    async notify(notice: AlertNotice): Promise<SendResult> {
      const turn = ++latest;
      clearTimeout(retry);
      const destinations = readDestinations();
      if (!destinations) return { ok: false, error: 'the notification destinations could not be read' };
      const { accepted, failed } = await deliver(notice, destinations);
      if (failed.size === 0) return { ok: true };
      if (accepted === 0) return { ok: false, error: `none of the ${failed.size} notification destinations accepted it` };
      if (turn === latest) scheduleRetry(notice, failed, turn, FIRST_RETRY_MS, 0);
      return { ok: true };
    },
  };
}
