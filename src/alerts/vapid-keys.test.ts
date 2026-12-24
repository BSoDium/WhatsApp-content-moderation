import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { StatementSync } from 'node:sqlite';

process.env.DB_PATH = 'data/test-vapid-keys.test.sqlite';

const { getVapidKeys, VAPID_KEYS_KEY } = await import('./vapid-keys.ts');
const { getRawValue, insertRawValueIfAbsent, listSettings, setRawValue, setSetting } = await import('../store/settings.ts');
const { getDb } = await import('../store/db.ts');

beforeEach(() => {
  getDb().prepare('DELETE FROM settings').run();
});

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

test('creates one key pair and keeps returning it', () => {
  const first = getVapidKeys();
  assert.ok(first.ok);
  assert.equal(Buffer.from(first.keys.publicKey, 'base64url').length, 65);
  assert.deepEqual(getVapidKeys(), first);
});

test('the keys are not among the settings the control app can read or write', () => {
  getVapidKeys();
  assert.equal(JSON.stringify(listSettings()).includes(VAPID_KEYS_KEY), false);
  assert.equal(setSetting(VAPID_KEYS_KEY, 'x').ok, false);
});

test('one failed read keeps the stored keys', (t) => {
  const before = getVapidKeys();
  t.mock.method(StatementSync.prototype, 'get', () => { throw new Error('database is locked'); }, { times: 1 });
  assert.deepEqual(getVapidKeys(), before);
});

test('reads that keep failing are an error, and the stored keys survive', (t) => {
  const before = getVapidKeys();
  const read = t.mock.method(StatementSync.prototype, 'get', () => { throw new Error('database is locked'); });
  assert.deepEqual(getVapidKeys(), { ok: false, error: 'the push keys could not be read' });
  read.mock.restore();
  assert.deepEqual(getVapidKeys(), before);
});

test('unreadable stored keys are an error and are not replaced', () => {
  for (const stored of ['{', 'null', '{"publicKey":"abc","privateKey":"def"}']) {
    setRawValue(VAPID_KEYS_KEY, stored);
    assert.deepEqual(getVapidKeys(), { ok: false, error: 'the stored push keys are not valid' });
    assert.equal(getRawValue(VAPID_KEYS_KEY), stored);
  }
});

test('insertRawValueIfAbsent never overwrites', () => {
  insertRawValueIfAbsent('SOME_KEY', 'first');
  insertRawValueIfAbsent('SOME_KEY', 'second');
  assert.equal(getRawValue('SOME_KEY'), 'first');
});
