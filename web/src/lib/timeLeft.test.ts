import { expect, test } from 'vitest';
import { describeTimeLeft } from './timeLeft';

test.each([
  [4_000, 'less than a minute left'],
  [55_000, 'about 1 minute left'],
  [89_000, 'about 1 minute left'],
  [130_000, 'about 2 minutes left'],
])('%i ms is worded roughly', (ms, text) => {
  expect(describeTimeLeft(ms)).toBe(text);
});
