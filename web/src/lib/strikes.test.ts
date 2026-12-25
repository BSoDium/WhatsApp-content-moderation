import { describe, expect, it } from 'vitest';
import { closestToBlock, strikeExpiry, strikeOutlook, strikesLeft, strikeText, type StrikeCount } from './strikes';

const messages = (count: number, limit = 3): StrikeCount => ({ kind: 'message', count, limit });
const calls = (count: number, limit = 3): StrikeCount => ({ kind: 'call', count, limit });

describe('strikeText', () => {
  it('measures strikes against the limit', () => {
    expect(strikeText(2, 3)).toBe('2 of 3 strikes');
    expect(strikeText(1, 1)).toBe('1 of 1 strike');
  });

  it('only counts them without a limit, or past it', () => {
    expect(strikeText(1, 3, { limited: false })).toBe('1 strike');
    expect(strikeText(4, 3)).toBe('4 strikes');
  });
});

describe('closestToBlock', () => {
  it('is undefined without strikes', () => {
    expect(closestToBlock([messages(0), calls(0)])).toBeUndefined();
  });

  it('picks the counter with the fewest strikes left, not the highest one', () => {
    expect(closestToBlock([messages(3, 6), calls(1, 2)])).toEqual(calls(1, 2));
  });

  it('never picks an empty counter, however low its limit', () => {
    expect(closestToBlock([messages(1, 5), calls(0, 1)])).toEqual(messages(1, 5));
  });

  it('prefers messages when both are as close', () => {
    expect(closestToBlock([messages(2), calls(2)])).toEqual(messages(2));
  });
});

describe('strikesLeft', () => {
  it('is one at the limit and past it, since the next strike blocks again', () => {
    expect([strikesLeft(messages(1)), strikesLeft(messages(3)), strikesLeft(messages(5))]).toEqual([2, 1, 1]);
  });
});

describe('strikeOutlook', () => {
  it('says how many more of each kind lead to a block', () => {
    expect(strikeOutlook(messages(2), calls(0), 'blocks')).toBe('Blocked after 1 more for messages or 3 more for calls.');
  });

  it('promises no block when none would follow', () => {
    for (const effect of ['none', 'unmoderated', 'blocked'] as const) expect(strikeOutlook(messages(2), calls(0), effect)).not.toContain('after');
  });
});

describe('strikeExpiry', () => {
  it('says when strikes go away, if they do', () => {
    expect(strikeExpiry(24 * 60 * 60 * 1000)).toBe('One expires after 1 day without a new one.');
    expect(strikeExpiry(0)).toBe('Strikes never expire.');
  });
});
