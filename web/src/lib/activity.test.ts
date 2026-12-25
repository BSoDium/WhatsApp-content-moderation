import { describe, expect, it } from 'vitest';
import { formatShortTimestamp } from './activity';

const NOW = new Date(2026, 11, 25, 18, 0).getTime();

// Newer ICU versions put a narrow no-break space before AM and PM.
function short(...date: [number, number, number, number, number]): string {
  return formatShortTimestamp(new Date(...date).getTime(), NOW).replace(/\s/g, ' ');
}

describe('formatShortTimestamp', () => {
  it('gives only the time for today', () => {
    expect(short(2026, 11, 25, 0, 5)).toBe('12:05 AM');
  });

  it('names the day from yesterday on, even less than a day ago', () => {
    expect(short(2026, 11, 24, 23, 50)).toBe('Dec 24, 11:50 PM');
  });

  it('adds the year for another one', () => {
    expect(short(2025, 11, 25, 9, 0)).toBe('Dec 25, 2025, 9:00 AM');
  });
});
