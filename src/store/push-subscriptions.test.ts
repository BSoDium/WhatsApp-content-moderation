import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-push-subscriptions.test.sqlite';

const { listPushSubscriptions, savePushSubscription, deletePushSubscription } = await import('./push-subscriptions.ts');

const PHONE = { endpoint: 'https://push.example/phone', keys: { p256dh: 'phone-key', auth: 'phone-auth' } };
const LAPTOP = { endpoint: 'https://push.example/laptop', keys: { p256dh: 'laptop-key', auth: 'laptop-auth' } };

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

test('saves, replaces by endpoint and deletes subscriptions', () => {
  assert.deepEqual(listPushSubscriptions(), []);
  savePushSubscription(PHONE);
  savePushSubscription(LAPTOP);
  const renewed = { ...PHONE, keys: { p256dh: 'new-key', auth: 'new-auth' } };
  savePushSubscription(renewed);
  const byEndpoint = new Map(listPushSubscriptions().map((subscription) => [subscription.endpoint, subscription]));
  assert.equal(byEndpoint.size, 2);
  assert.deepEqual(byEndpoint.get(PHONE.endpoint), renewed);

  assert.equal(deletePushSubscription(PHONE.endpoint), true);
  assert.equal(deletePushSubscription(PHONE.endpoint), false);
  assert.deepEqual(listPushSubscriptions(), [LAPTOP]);
});
