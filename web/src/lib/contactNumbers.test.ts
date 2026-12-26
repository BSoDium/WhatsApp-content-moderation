import { describe, expect, it } from 'vitest';
import { matchesQuery, matchingNumber, namesakeFinder } from './contact';
import type { Contact } from './types';

function contact(id: string, name: string, numbers?: string[]): Contact {
  return { id, name, numbers } as Contact;
}

describe('finding a contact by number', () => {
  const merged = contact('111@s.whatsapp.net', 'Ada', ['111@s.whatsapp.net', '222@s.whatsapp.net']);

  it('says which of a merged contact’s numbers matched', () => {
    expect(matchingNumber(merged, '+2 2')).toBe('222@s.whatsapp.net');
    expect(matchesQuery(merged, '+2 2')).toBe(true);
  });

  it('matches no number when the search has no digits', () => {
    expect(matchingNumber(merged, 'zed')).toBeUndefined();
    expect(matchesQuery(merged, 'zed')).toBe(false);
  });
});

describe('namesakeFinder', () => {
  it('finds contacts of the same name, whatever the case', () => {
    const [ada, other, bob] = [contact('1', 'Ada'), contact('2', 'ada '), contact('3', 'Bob')];
    const hasNamesake = namesakeFinder([ada, other, bob]);
    expect([ada, other, bob].map(hasNamesake)).toEqual([true, true, false]);
  });
});
