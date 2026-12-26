import { expect, test } from 'vitest';
import { scramble, shuffle } from './scramble';

const TEXT = 'Flag "réponds-moi", 2 times 🍕 (ответь).';

test('a scrambled text keeps everything that decides its shape', () => {
  const scrambled = scramble(TEXT);
  expect(Array.from(scrambled)).toHaveLength(Array.from(TEXT).length);
  expect(scrambled.replace(/[a-z0-9]/g, '.')).toBe(TEXT.replace(/[A-Za-zé0-9]/g, '.'));
});

test('shuffling none of it changes nothing', () => {
  expect(shuffle('abc def', 0)).toBe('abc def');
});
