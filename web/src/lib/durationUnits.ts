const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

export const DURATION_UNITS = [
  { name: 'seconds', ms: SECOND_MS },
  { name: 'minutes', ms: MINUTE_MS },
  { name: 'hours', ms: HOUR_MS },
  { name: 'days', ms: 24 * HOUR_MS },
] as const;

export type DurationUnit = (typeof DURATION_UNITS)[number]['name'];

const DECIMALS = 3;

function sizeOf(unit: DurationUnit): number {
  return DURATION_UNITS.find(({ name }) => name === unit)!.ms;
}

/** The largest unit that expresses it as a whole number. Below two days it stays in hours, as people say "24 hours" of a block. */
export function naturalUnit(ms: number): DurationUnit {
  if (ms === 0) return 'hours';
  const fitting = DURATION_UNITS.filter(({ name, ms: size }) => ms % size === 0 && (name !== 'days' || ms >= 2 * size));
  return fitting.at(-1)?.name ?? 'seconds';
}

export function amountIn(unit: DurationUnit, ms: number): string {
  return String(Number((ms / sizeOf(unit)).toFixed(DECIMALS)));
}

/** Whole milliseconds, or null when the amount is not a number. */
export function toMs(amount: string, unit: DurationUnit): number | null {
  if (amount.trim() === '' || !Number.isFinite(Number(amount))) return null;
  return Math.round(Number(amount) * sizeOf(unit));
}
