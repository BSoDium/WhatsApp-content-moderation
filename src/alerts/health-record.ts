import { createLogger } from '../cli/logger.ts';
import { getRawValue, setRawValue } from '../store/settings.ts';
import type { OutageKind } from './outage-monitor.ts';

const HEALTH_RECORD_KEY = 'WHATSAPP_HEALTH';

const logger = createLogger('health-record');

export interface HealthRecord {
  lastHealthyAt: number | null;
  // The kinds of the current outage already sent, so a restart in the middle of it doesn't repeat them.
  alertedKinds: OutageKind[];
}

export function readHealthRecord(): HealthRecord {
  const raw = getRawValue(HEALTH_RECORD_KEY);
  if (raw === undefined) return { lastHealthyAt: null, alertedKinds: [] };
  try {
    return JSON.parse(raw) as HealthRecord;
  } catch (err) {
    logger.warn({ error: err instanceof Error ? err.message : String(err) }, 'ignoring an unreadable health record');
    return { lastHealthyAt: null, alertedKinds: [] };
  }
}

export function writeHealthRecord(record: HealthRecord): void {
  try {
    setRawValue(HEALTH_RECORD_KEY, JSON.stringify(record));
  } catch (err) {
    logger.error({ error: err instanceof Error ? err.message : String(err) }, 'could not save the health record');
  }
}
