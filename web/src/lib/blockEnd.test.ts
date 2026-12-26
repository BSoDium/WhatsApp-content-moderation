import { expect, test } from 'vitest';
import { blockedLabel, daysFrom, defaultCustomEnd, describeDistance, describeEnd, fromDateTimeInput, toDateTimeInput } from './blockEnd';

const NOW = new Date(2026, 11, 30, 21, 5).getTime();

test('counts calendar days, across a year end too', () => {
  expect(new Date(daysFrom(NOW, 2))).toEqual(new Date(2027, 0, 1, 21, 5));
});

test('names a close end by its weekday and a distant one by its date', () => {
  expect(describeEnd(daysFrom(NOW, 1), NOW)).toMatch(/^Thu/);
  expect(describeEnd(daysFrom(NOW, 7), NOW)).toMatch(/Jan 6/);
});

test('a date field round-trips in local time', () => {
  expect(toDateTimeInput(NOW)).toBe('2026-12-30T21:05');
  expect(fromDateTimeInput('2026-12-30T21:05')).toBe(NOW);
});

test('says how far off an end is by calendar day', () => {
  expect(describeDistance(NOW + 60_000, NOW)).toBe('Later today');
  expect(describeDistance(defaultCustomEnd(NOW), NOW)).toBe('Tomorrow, Thursday');
  expect(describeDistance(daysFrom(NOW, 7), NOW)).toBe('Wednesday, in 7 days');
  expect(describeDistance(NOW, NOW)).toBe('That time has passed.');
});

test('an empty date or time field is not a date', () => {
  expect(fromDateTimeInput('2026-12-30T')).toBeNull();
  expect(fromDateTimeInput('T09:00')).toBeNull();
  expect(fromDateTimeInput('')).toBeNull();
});

test('suggests the next morning', () => {
  expect(toDateTimeInput(defaultCustomEnd(NOW))).toBe('2026-12-31T09:00');
});

test('says so when a block has no end', () => {
  expect(blockedLabel(null)).toBe('Blocked with no end date');
});
