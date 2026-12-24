import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { outageNotification } from './outageNotification';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('an outage stays on screen, and its recovery replaces it', () => {
  const outage = outageNotification(JSON.stringify({ title: 'Down', body: 'Not moderated', urgent: true }));
  const recovery = outageNotification(JSON.stringify({ title: 'Back', body: 'Moderated again', urgent: false }));
  expect(outage).toMatchObject({ title: 'Down', options: { body: 'Not moderated', requireInteraction: true, renotify: true } });
  expect(recovery).toMatchObject({ title: 'Back', options: { requireInteraction: false, renotify: true } });
  expect(recovery.options.tag).toBe(outage.options.tag);
});

test.each([undefined, '', 'not json', 'null', '"text"', '[]', '{}', '{"title":1,"body":2}'])('a broken payload still shows something: %s', (payload) => {
  const { title, options } = outageNotification(payload);
  expect(title).toBe('Curtain');
  expect(options.body).toMatch(/\w/);
  expect(options.requireInteraction).toBe(false);
});
