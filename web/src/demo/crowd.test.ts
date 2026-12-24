import { expect, test } from 'vitest';
import { crowd, crowdSizeFromUrl } from './crowd';
import { createSeededBackend } from './history';
import { DEMO_PEOPLE } from './people';

const NOW = Date.UTC(2026, 8, 30, 12, 0, 0);

test('extra contacts are distinct and keep to the numbers reserved for fiction', () => {
  const people = crowd(20_000);
  const ids = new Set([...DEMO_PEOPLE, ...people].map((person) => person.id));
  expect(ids.size).toBe(DEMO_PEOPLE.length + people.length);
  expect(new Set(people.map((person) => person.name)).size).toBe(people.length);
  for (const id of ids) expect(id).toMatch(/^3363998\d{4}@s\.whatsapp\.net$/);
});

test('they join the usual contacts without changing them', () => {
  const usual = createSeededBackend(NOW).listContacts(NOW);
  const crowded = createSeededBackend(NOW, crowd(100)).listContacts(NOW);
  expect(crowded).toHaveLength(usual.length + 100);
  expect(crowded.slice(0, usual.length - 1)).toEqual(usual.slice(0, usual.length - 1));
});

test('the address decides how many there are', () => {
  expect(crowdSizeFromUrl('?contacts=5000')).toBe(5000);
  expect(crowdSizeFromUrl('')).toBe(0);
  expect(crowdSizeFromUrl('?contacts=many')).toBe(0);
});
