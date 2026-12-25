import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatScore } from './eval-score.ts';

test('separates missed violations, wrong flags and errors', () => {
  const score = { model: 'auto:smart', total: 10, missed: 1, wronglyFlagged: 2, errors: 3, latenciesMs: [900, 100, 300] };

  assert.equal(formatScore(score), 'auto:smart: 4/10 as expected, 1 missed, 2 wrongly flagged, 3 errors, median 300 ms');
});

test('a model that never answered has no latency', () => {
  assert.match(formatScore({ model: 'm', total: 2, missed: 0, wronglyFlagged: 0, errors: 2, latenciesMs: [] }), /0\/2 as expected.*no reply/);
});
