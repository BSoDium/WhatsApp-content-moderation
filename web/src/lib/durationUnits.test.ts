import { describe, expect, it } from 'vitest';
import { amountIn, naturalUnit, toMs } from './durationUnits';

const HOUR_MS = 3_600_000;

describe('naturalUnit', () => {
  it.each([
    [7000, 'seconds'],
    [90_000, 'seconds'],
    [300_000, 'minutes'],
    [24 * HOUR_MS, 'hours'],
    [36 * HOUR_MS, 'hours'],
    [7 * 24 * HOUR_MS, 'days'],
    [0, 'hours'],
    [1, 'seconds'],
  ])('shows %i ms in %s', (ms, unit) => {
    expect(naturalUnit(ms)).toBe(unit);
  });
});

describe('amounts', () => {
  it('goes back and forth', () => {
    expect(amountIn('days', 36 * HOUR_MS)).toBe('1.5');
    expect(toMs('1.5', 'days')).toBe(36 * HOUR_MS);
    expect(toMs('0', 'days')).toBe(0);
  });

  it('refuses what is not a number', () => {
    expect(toMs('', 'hours')).toBeNull();
    expect(toMs('soon', 'hours')).toBeNull();
  });
});
