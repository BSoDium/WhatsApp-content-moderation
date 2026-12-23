import { expect, test } from 'vitest';
import { chatUrl, compactRelativeTime, relativeTime } from './contact';

const HOUR_MS = 60 * 60 * 1000;

test('words the same moment in full and compactly', () => {
  const twoHoursAgo = Date.now() - 2 * HOUR_MS;
  expect(relativeTime(twoHoursAgo)).toBe('Last interaction 2 hours ago');
  expect(compactRelativeTime(twoHoursAgo)).toBe('2h ago');
});

test('handles the last minute and a contact with no messages', () => {
  expect(relativeTime(Date.now())).toBe('Last interaction just now');
  expect(compactRelativeTime(Date.now())).toBe('just now');
  expect(relativeTime(null)).toBe('No interactions yet');
  expect(compactRelativeTime(null)).toBe('No interactions yet');
});

test('links to a chat only when the phone number is known', () => {
  expect(chatUrl('33639980001@s.whatsapp.net')).toBe('https://wa.me/33639980001');
  expect(chatUrl('123456789012345@lid')).toBeNull();
});
