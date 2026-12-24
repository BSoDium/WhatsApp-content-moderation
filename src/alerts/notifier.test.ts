import { test, after, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import type { Destination } from './destinations.ts';

process.env.DB_PATH = 'data/test-notifier.test.sqlite';

const { createNotifier } = await import('./notifier.ts');
const { listDestinations } = await import('./destinations.ts');
const { ALERT_URL_KEY } = await import('./ntfy.ts');
const { setSetting } = await import('../store/settings.ts');
const { savePushSubscription } = await import('../store/push-subscriptions.ts');

const DOWN = { title: 'Down', body: 'Body', urgent: true };
const BACK = { title: 'Back', body: 'Body', urgent: false };
const REFUSED = { ok: false as const, error: 'refused' };
const HALF_MINUTE_MS = 30_000;
const DAY_MS = 24 * 60 * 60 * 1000;

let sent: string[];
let refusing: Set<string>;

function destination(id: string): Destination {
  return {
    id,
    label: id,
    send: async ({ title }) => {
      sent.push(`${id}: ${title}`);
      if (id === 'gone') return { ...REFUSED, gone: true };
      return refusing.has(id) ? REFUSED : { ok: true };
    },
  };
}

const notifierFor = (...ids: string[]) => createNotifier({ list: () => ids.map(destination) });

async function pass(ms: number): Promise<void> {
  mock.timers.tick(ms);
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

beforeEach(() => {
  sent = [];
  refusing = new Set();
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout'] });
});

after(() => {
  mock.timers.reset();
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

test('succeeds when there is nowhere to send, or only a device that is gone', async () => {
  assert.deepEqual(await notifierFor().notify(DOWN), { ok: true });
  assert.deepEqual(await notifierFor('gone').notify(DOWN), { ok: true });
});

test('fails when nobody was reached, and leaves the retry to the caller', async () => {
  refusing = new Set(['a', 'b']);
  assert.deepEqual(await notifierFor('a', 'b').notify(DOWN), { ok: false, error: 'none of the 2 notification destinations accepted it' });
  await pass(DAY_MS);
  assert.equal(sent.length, 2);
});

test('retries only the destinations that were missed', async () => {
  refusing = new Set(['b']);
  assert.deepEqual(await notifierFor('a', 'b').notify(DOWN), { ok: true });
  await pass(HALF_MINUTE_MS);
  refusing.clear();
  await pass(HALF_MINUTE_MS);
  assert.deepEqual(sent, ['a: Down', 'b: Down', 'b: Down'], 'the second retry waits longer');
  await pass(HALF_MINUTE_MS);
  await pass(DAY_MS);
  assert.deepEqual(sent, ['a: Down', 'b: Down', 'b: Down', 'b: Down']);
});

test('a newer notice replaces the retries of an older one', async () => {
  refusing = new Set(['b']);
  const { notify } = notifierFor('a', 'b');
  await notify(DOWN);
  refusing.clear();
  await notify(BACK);
  await pass(DAY_MS);
  assert.deepEqual(sent, ['a: Down', 'b: Down', 'a: Back', 'b: Back']);
});

test('does not retry a device that was turned off, and gives up after a day', async () => {
  refusing = new Set(['b']);
  let ids = ['a', 'b'];
  const { notify } = createNotifier({ list: () => ids.map(destination) });
  await notify(DOWN);
  ids = ['a'];
  await pass(DAY_MS);
  assert.equal(sent.length, 2);

  ids = ['a', 'b'];
  await notify(DOWN);
  for (let i = 0; i < 100; i++) await pass(DAY_MS / 24);
  const total = sent.length;
  for (let i = 0; i < 100; i++) await pass(DAY_MS / 24);
  assert.equal(sent.length, total);
});

test('fails when the destinations cannot be read', async () => {
  const { notify } = createNotifier({
    list: () => {
      throw new Error('locked');
    },
  });
  assert.equal((await notify(DOWN)).ok, false);
});

test('lists the ntfy topic only while a URL is set, and never labels a device with its endpoint', () => {
  assert.deepEqual(listDestinations(), []);
  const keys = { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: randomBytes(16).toString('base64url') };
  savePushSubscription({ endpoint: 'https://push.example/secret', keys });
  setSetting(ALERT_URL_KEY, 'https://ntfy.example/topic');
  assert.deepEqual(listDestinations().map(({ label }) => label), ['ntfy', 'push.example']);
});
