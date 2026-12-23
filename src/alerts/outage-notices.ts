import type { AlertNotice } from './ntfy.ts';
import type { OutageKind } from './outage-monitor.ts';

const MINUTE_MS = 60 * 1000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const DOWN_MESSAGES: Record<OutageKind, { title: string; action: string }> = {
  disconnected: { title: 'WhatsApp is disconnected', action: 'If this lasts, check the server and its internet connection, then restart the app.' },
  'logged-out': { title: 'WhatsApp was logged out', action: 'It will not reconnect by itself. Link the device again from the server.' },
  'not-linked': { title: 'WhatsApp needs linking', action: 'Scan the QR code in the server logs to link the device.' },
  stalled: { title: 'WhatsApp stopped delivering messages', action: 'The connection looks open but messages are not getting through. Restart the app.' },
};

function formatOfflineTime(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / MINUTE_MS));
  const totalHours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  if (totalHours === 0) return `${totalMinutes} min`;
  if (totalHours < HOURS_PER_DAY) return `${totalHours} h ${totalMinutes % MINUTES_PER_HOUR} min`;
  return `${Math.floor(totalHours / HOURS_PER_DAY)} d ${totalHours % HOURS_PER_DAY} h`;
}

export function downNotice(kind: OutageKind, offlineMs: number): AlertNotice {
  const { title, action } = DOWN_MESSAGES[kind];
  return { title, body: `Messages have not been moderated for ${formatOfflineTime(offlineMs)}. ${action}`, urgent: true };
}

export function recoveredNotice(offlineMs: number): AlertNotice {
  return {
    title: 'WhatsApp is connected again',
    body: `Moderation is running again after ${formatOfflineTime(offlineMs)}. Messages that arrived in that time may not have been checked.`,
    urgent: false,
  };
}
