import { createLogger } from '../cli/logger.ts';
import type { ConnectionState } from '../whatsapp/connection-state.ts';
import type { AlertNotice, SendResult } from './ntfy.ts';
import type { HealthRecord } from './health-record.ts';
import { downNotice, recoveredNotice } from './outage-notices.ts';

export type OutageKind = 'disconnected' | 'logged-out' | 'not-linked' | 'stalled';

export interface Outage {
  kind: OutageKind;
  since: number;
}

interface OutageMonitorOptions {
  getConnectionState: () => ConnectionState;
  getStalledSince: () => number | null;
  record: { read: () => HealthRecord; write: (record: HealthRecord) => void };
  notify: (notice: AlertNotice) => Promise<SendResult>;
  onChange: () => void;
  now?: () => number;
}

const MINUTE_MS = 60 * 1000;
const ALERT_AFTER_MS = 5 * MINUTE_MS;
// A socket that opens and drops again within this is still an outage, or a flapping connection would reset the clock forever.
const STABLE_OPEN_MS = MINUTE_MS;
// Longer than STABLE_OPEN_MS, so a restart after a long downtime reports the recovery instead of a new outage; shorter than the DNS watchdog's restart window, or its restarts would keep postponing the alert.
const OBSERVE_MS = STABLE_OPEN_MS + STABLE_OPEN_MS / 2;

const NEEDS_ACTION: ReadonlySet<OutageKind> = new Set(['logged-out', 'stalled']);

const logger = createLogger('outage-monitor');

/**
 * Decides when moderation has been without WhatsApp long enough to tell
 * someone. `check` is meant to be called on a fixed interval. It keeps the
 * last healthy time on disk, so time spent with the process or the host down
 * counts as part of the outage. A failed notification is kept and retried on
 * the next check; it never throws for one.
 */
export function createOutageMonitor({ getConnectionState, getStalledSince, record, notify, onChange, now = Date.now }: OutageMonitorOptions) {
  const startedAt = now();
  let { lastHealthyAt, alertedKinds } = record.read();
  let ongoing: { since: number; observedAt: number } | null = null;
  let raised: Outage | null = null;
  let pending: { notice: AlertNotice; kind: OutageKind | null } | null = null;
  let sending = false;
  let seenHealthy = false;
  let reopenedAt: number | null = null;

  function setRaised(next: Outage | null): void {
    if (raised?.kind === next?.kind && raised?.since === next?.since) return;
    raised = next;
    onChange();
  }

  function currentKind({ status }: ConnectionState, stalled: boolean): OutageKind {
    if (stalled) return 'stalled';
    if (status === 'logged-out') return 'logged-out';
    if (status === 'awaiting-link') return 'not-linked';
    return status === 'open' && raised ? raised.kind : 'disconnected';
  }

  function recordHealthy(at: number): void {
    const since = ongoing?.since ?? lastHealthyAt ?? at;
    if (alertedKinds.length > 0 || at - since >= ALERT_AFTER_MS) {
      logger.info({ offlineMs: at - since }, 'WhatsApp is back after an outage');
      pending = { notice: recoveredNotice(at - since), kind: null };
    } else if (pending?.kind) {
      pending = null;
    }
    ongoing = null;
    lastHealthyAt = at;
    seenHealthy = true;
    alertedKinds = [];
    record.write({ lastHealthyAt, alertedKinds });
    setRaised(null);
  }

  function recordUnhealthy(at: number, state: ConnectionState, stalledSince: number | null): void {
    ongoing ??= { since: stalledSince ?? lastHealthyAt ?? startedAt, observedAt: seenHealthy ? at : startedAt };
    const kind = currentKind(state, stalledSince !== null);
    const overdue = at - ongoing.since >= ALERT_AFTER_MS && at - ongoing.observedAt >= OBSERVE_MS;
    if (!raised && !NEEDS_ACTION.has(kind) && !overdue) return;

    if (raised?.kind !== kind) logger.error({ kind, offlineMs: at - ongoing.since }, 'WhatsApp outage: messages are not being moderated');
    setRaised({ kind, since: ongoing.since });
    if (alertedKinds.includes(kind)) {
      if (pending?.kind) pending = null;
      return;
    }
    pending = { notice: downNotice(kind, at - ongoing.since), kind };
  }

  async function deliverPending(): Promise<void> {
    if (!pending || sending) return;
    const attempt = pending;
    sending = true;
    const result = await notify(attempt.notice);
    sending = false;
    if (!result.ok) {
      logger.warn({ error: result.error }, 'could not send the outage alert; retrying on the next check');
      return;
    }
    if (pending === attempt) pending = null;
    if (attempt.kind && ongoing) {
      alertedKinds = [...alertedKinds, attempt.kind];
      record.write({ lastHealthyAt, alertedKinds });
    }
  }

  // An internet cut that blocks the alert usually ends for both at once; without this wait the overdue alert would go out just as WhatsApp comes back.
  function mayBeRecovering(at: number, status: ConnectionState['status']): boolean {
    if (status !== 'open') {
      reopenedAt = null;
      return false;
    }
    reopenedAt ??= at;
    return at - reopenedAt < OBSERVE_MS;
  }

  return {
    async check(): Promise<void> {
      const at = now();
      const state = getConnectionState();
      const stalledSince = state.status === 'open' ? getStalledSince() : null;
      const healthy = state.status === 'open' && stalledSince === null && at - state.since >= STABLE_OPEN_MS;
      if (healthy) recordHealthy(at);
      else recordUnhealthy(at, state, stalledSince);
      const hold = mayBeRecovering(at, state.status) && !healthy && stalledSince === null;
      if (!hold) await deliverPending();
    },
    getOutage(): Outage | null {
      return raised;
    },
  };
}
