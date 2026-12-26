import { formatTimestamp } from './activity';

export interface BlockPreset {
  label: string;
  days: number;
}

export const BLOCK_PRESETS: BlockPreset[] = [
  { label: '1 day', days: 1 },
  { label: '2 days', days: 2 },
  { label: '1 week', days: 7 },
];

export const NO_END_LABEL = 'No end date';

const DAYS_NAMED_BY_WEEKDAY = 6;
const DEFAULT_CUSTOM_END = { days: 1, hour: 9 };
const WEEKDAY_FORMAT = new Intl.DateTimeFormat('en', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const DATE_FORMAT = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// By calendar day rather than 24 hours, so a clock change doesn't shift the time of day.
export function daysFrom(now: number, days: number): number {
  const end = new Date(now);
  end.setDate(end.getDate() + days);
  return end.getTime();
}

export function describeEnd(unblockAt: number, now: number): string {
  return (unblockAt < daysFrom(now, DAYS_NAMED_BY_WEEKDAY) ? WEEKDAY_FORMAT : DATE_FORMAT).format(unblockAt);
}

export function blockedLabel(unblockAt: number | null): string {
  return unblockAt === null ? 'Blocked with no end date' : `Blocked until ${formatTimestamp(unblockAt)}`;
}

const LONG_WEEKDAY_FORMAT = new Intl.DateTimeFormat('en', { weekday: 'long' });
const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(ms: number): number {
  return new Date(ms).setHours(0, 0, 0, 0);
}

/** Says how far off a chosen end is, as a check on the date picked. */
export function describeDistance(end: number, now: number): string {
  if (end <= now) return 'That time has passed.';
  // Rounded, because a day on which the clocks change is an hour shorter or longer.
  const days = Math.round((startOfDay(end) - startOfDay(now)) / DAY_MS);
  if (days === 0) return 'Later today';
  const weekday = LONG_WEEKDAY_FORMAT.format(end);
  return days === 1 ? `Tomorrow, ${weekday}` : `${weekday}, in ${days} days`;
}

/** Local time without a zone, as `date` and `time` inputs hold it, joined by a `T`. */
export function toDateTimeInput(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number, length = 2) => String(value).padStart(length, '0');
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Null when the field is empty or half filled in. */
export function fromDateTimeInput(value: string): number | null {
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

export function defaultCustomEnd(now: number): number {
  return new Date(daysFrom(now, DEFAULT_CUSTOM_END.days)).setHours(DEFAULT_CUSTOM_END.hour, 0, 0, 0);
}
