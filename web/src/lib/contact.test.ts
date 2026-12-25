import { expect, test } from 'vitest';
import { chatUrl, compactRelativeTime, matchesQuery, mergeCandidates, relativeTime } from './contact';
import type { Contact } from './types';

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

function contact(id: string, name: string, extra: Partial<Contact> = {}): Contact {
  return { id: `${id}@s.whatsapp.net`, name, lastMessageAt: null, isSelf: false, allowSelf: false, ...extra };
}

test('finds a merged contact by any of its numbers', () => {
  const merged = contact('33639980001', 'Alice', { numbers: ['33639980001@s.whatsapp.net', '33639980002@s.whatsapp.net'] });
  expect(matchesQuery(merged, '39980002')).toBe(true);
  expect(matchesQuery(merged, '39980003')).toBe(false);
});

test('offers contacts of the same name first, and never the contact itself or the own account', () => {
  const alice = contact('1', 'Alice');
  const others = [contact('2', 'Bob', { lastMessageAt: 9 }), contact('3', 'Me', { isSelf: true }), contact('4', ' alice ')];
  expect(mergeCandidates(alice, [alice, ...others]).map(({ id }) => id.split('@')[0])).toEqual(['4', '2']);
});
