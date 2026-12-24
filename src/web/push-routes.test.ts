import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-push-routes.test.sqlite';

const { createControlServer } = await import('./control-server.ts');
const { VAPID_KEYS_KEY } = await import('../alerts/vapid-keys.ts');
const { deletePushSubscription, listPushSubscriptions } = await import('../store/push-subscriptions.ts');
const { getRawValue, setRawValue } = await import('../store/settings.ts');

const ALLOWED = 'alice@github';
const ENDPOINT = 'https://push.example/secret-endpoint';
const SUBSCRIPTION = {
  endpoint: ENDPOINT,
  keys: { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: randomBytes(16).toString('base64url') },
};

beforeEach(() => {
  for (const { endpoint } of listPushSubscriptions()) deletePushSubscription(endpoint);
});

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

async function withServer(run, sendResult = { ok: true }) {
  const sent = [];
  const sendPush = async (subscription, notice) => {
    sent.push({ subscription, notice });
    return sendResult;
  };
  const server = createControlServer({ allowedLogin: ALLOWED, sendPush });
  const port = await server.listen(0);
  const call = async (path, body, headers = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/push/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Tailscale-User-Login': ALLOWED, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  try {
    await run(call, sent);
  } finally {
    await server.close();
  }
}

test('GET /api/push/key returns the same public key each time, and never the private one', async () => {
  await withServer(async (call) => {
    const first = await call('key');
    assert.equal(first.status, 200);
    assert.deepEqual(Object.keys(first.body), ['publicKey']);
    assert.equal(Buffer.from(first.body.publicKey, 'base64url').length, 65);
    assert.deepEqual(await call('key'), first);
  });
});

test('GET /api/push/key answers 500 when the keys cannot be used', async () => {
  const stored = getRawValue(VAPID_KEYS_KEY);
  setRawValue(VAPID_KEYS_KEY, '{');
  await withServer(async (call) => {
    const { status, body } = await call('key');
    assert.equal(status, 500);
    assert.match(body.error, /^Notifications are not available/);
  });
  setRawValue(VAPID_KEYS_KEY, stored);
});

test('subscribing with confirm sends the notice first, then stores the device', async () => {
  await withServer(async (call, sent) => {
    assert.deepEqual(await call('subscribe', { subscription: { ...SUBSCRIPTION, expirationTime: null }, confirm: true }), { status: 200, body: { subscribed: true } });
    assert.deepEqual(sent, [
      {
        subscription: SUBSCRIPTION,
        notice: { title: 'Disconnection alerts are on', body: 'This device will be told when WhatsApp stops being moderated.', urgent: false },
      },
    ]);
    assert.deepEqual(listPushSubscriptions(), [SUBSCRIPTION]);
  });
});

test('subscribing without confirm stores silently, and repeating it keeps one row', async () => {
  await withServer(async (call, sent) => {
    for (let i = 0; i < 2; i += 1) assert.equal((await call('subscribe', { subscription: SUBSCRIPTION, confirm: false })).status, 200);
    assert.deepEqual(sent, []);
    assert.deepEqual(listPushSubscriptions(), [SUBSCRIPTION]);
  });
});

test('a confirmation that fails stores nothing and does not name the endpoint', async () => {
  await withServer(
    async (call) => {
      const { status, body } = await call('subscribe', { subscription: SUBSCRIPTION, confirm: true });
      assert.equal(status, 502);
      assert.match(body.error, /^The test notification could not be sent/);
      assert.equal(body.error.includes('secret-endpoint'), false);
      assert.deepEqual(listPushSubscriptions(), []);
    },
    { ok: false, gone: false, error: 'ECONNREFUSED' },
  );
});

test('rejects an invalid subscription, confirm flag or endpoint', async () => {
  const { keys } = SUBSCRIPTION;
  const subscriptions = [
    undefined,
    null,
    'text',
    { endpoint: ENDPOINT },
    { endpoint: 'http://push.example/secret-endpoint', keys },
    { endpoint: 'nonsense', keys },
    { endpoint: `https://push.example/${'a'.repeat(2048)}`, keys },
    { endpoint: 'https://user:secret@push.example/device', keys },
    { endpoint: ENDPOINT, keys: { ...keys, p256dh: Buffer.alloc(65, 1).toString('base64url') } },
    { endpoint: ENDPOINT, keys: { ...keys, p256dh: randomBytes(64).toString('base64url') } },
    { endpoint: ENDPOINT, keys: { ...keys, auth: randomBytes(15).toString('base64url') } },
    { endpoint: ENDPOINT, keys: { ...keys, auth: `${keys.auth}!` } },
  ];
  await withServer(async (call, sent) => {
    for (const subscription of subscriptions) {
      const { status, body } = await call('subscribe', { subscription, confirm: true });
      assert.equal(status, 400, JSON.stringify(subscription));
      assert.equal(body.error.includes('secret-endpoint'), false);
    }
    assert.equal((await call('subscribe', null)).status, 400);
    assert.equal((await call('subscribe', { subscription: SUBSCRIPTION })).status, 400);
    assert.equal((await call('unsubscribe', {})).status, 400);
    assert.deepEqual(sent, []);
    assert.deepEqual(listPushSubscriptions(), []);
  });
});

test('unsubscribing deletes the device and can be repeated', async () => {
  await withServer(async (call) => {
    await call('subscribe', { subscription: SUBSCRIPTION, confirm: false });
    for (let i = 0; i < 2; i += 1) assert.deepEqual(await call('unsubscribe', { endpoint: ENDPOINT }), { status: 200, body: { subscribed: false } });
    assert.deepEqual(listPushSubscriptions(), []);
  });
});

test('every push route needs the Tailscale identity, and the POSTs need JSON', async () => {
  await withServer(async (call) => {
    const stranger = { 'Tailscale-User-Login': 'mallory@github' };
    const subscribeBody = { subscription: SUBSCRIPTION, confirm: false };
    assert.equal((await call('key', undefined, stranger)).status, 403);
    assert.equal((await call('subscribe', subscribeBody, stranger)).status, 403);
    assert.equal((await call('unsubscribe', { endpoint: ENDPOINT }, stranger)).status, 403);
    assert.equal((await call('subscribe', subscribeBody, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await call('unsubscribe', { endpoint: ENDPOINT }, { 'Content-Type': 'text/plain' })).status, 415);
    assert.deepEqual(listPushSubscriptions(), []);
  });
});

test('unknown push paths are a 404', async () => {
  await withServer(async (call) => {
    assert.equal((await call('nothing')).status, 404);
    assert.equal((await call('subscribe')).status, 404);
  });
});
