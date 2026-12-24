import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { rmSync } from 'node:fs';
import ece from 'http_ece';

process.env.DB_PATH = 'data/test-web-push.test.sqlite';

const { sendWebPush } = await import('./web-push.ts');
const { getVapidKeys, VAPID_KEYS_KEY } = await import('./vapid-keys.ts');
const { deletePushSubscription, listPushSubscriptions, savePushSubscription } = await import('../store/push-subscriptions.ts');
const { getRawValue, setRawValue } = await import('../store/settings.ts');

const NOTICE = { title: 'WhatsApp is disconnected', body: 'Élodie', urgent: true };

function makeDevice(name: string) {
  const curve = createECDH('prime256v1');
  const p256dh = curve.generateKeys('base64url');
  const auth = randomBytes(16).toString('base64url');
  return { curve, auth, subscription: { endpoint: `https://push.example/secret-${name}`, keys: { p256dh, auth } } };
}

interface Received { path: string; headers: IncomingHttpHeaders; body: Buffer }

// Endpoints must be https, so the fake push service is plain http behind a fetch that swaps the origin.
async function withPushService(statusOf: (path: string) => number, run: (request: typeof fetch, received: Received[]) => Promise<void>) {
  const received: Received[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const path = req.url ?? '';
    received.push({ path, headers: req.headers, body: Buffer.concat(chunks) });
    res.writeHead(statusOf(path), { Location: '/redirected' }).end('details');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run((url, init) => fetch(String(url).replace('https://push.example', `http://127.0.0.1:${port}`), init), received);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

beforeEach(() => {
  for (const { endpoint } of listPushSubscriptions()) deletePushSubscription(endpoint);
});

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

test('sends an encrypted, signed notice that only the device can read', async () => {
  const { curve, auth, subscription } = makeDevice('phone');
  await withPushService(() => 201, async (request, received) => {
    assert.deepEqual(await sendWebPush(subscription, NOTICE, request), { ok: true });
    assert.deepEqual(await sendWebPush(subscription, { ...NOTICE, urgent: false }, request), { ok: true });
    const [{ path, headers, body }, calm] = received;
    assert.equal(path, '/secret-phone');
    assert.equal(headers.ttl, '604800');
    assert.equal(headers.topic, 'whatsapp-outage');
    assert.equal(headers.urgency, 'high');
    assert.equal(calm.headers.urgency, 'normal');
    assert.equal(headers['content-encoding'], 'aes128gcm');
    assert.equal(headers['content-length'], String(body.length));
    const decrypted = ece.decrypt(body, { version: 'aes128gcm', privateKey: curve, authSecret: auth });
    assert.deepEqual(JSON.parse(decrypted.toString()), NOTICE);

    const vapid = getVapidKeys();
    assert.ok(vapid.ok);
    const [, token, key] = /^vapid t=(.+), k=(.+)$/.exec(headers.authorization ?? '') ?? [];
    assert.equal(key, vapid.keys.publicKey);
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    assert.equal(claims.aud, 'https://push.example');
    assert.equal(claims.sub, 'https://github.com/BSoDium/WhatsApp-curtain');
  });
});

test('deletes a subscription the push service no longer knows', async () => {
  for (const status of [404, 410]) {
    const { subscription } = makeDevice('old');
    savePushSubscription(subscription);
    await withPushService(() => status, async (request) => {
      assert.deepEqual(await sendWebPush(subscription, NOTICE, request), { ok: false, gone: true, error: `the push service answered ${status}` });
    });
    assert.deepEqual(listPushSubscriptions(), []);
  }
});

test('keeps a subscription after any other refusal, and does not follow redirects', async () => {
  const { subscription } = makeDevice('phone');
  savePushSubscription(subscription);
  for (const status of [307, 403, 429, 500]) {
    await withPushService(() => status, async (request, received) => {
      assert.deepEqual(await sendWebPush(subscription, NOTICE, request), { ok: false, gone: false, error: `the push service answered ${status}` });
      assert.equal(received.length, 1);
    });
  }
  assert.equal(listPushSubscriptions().length, 1);
});

test('reports network, key and encryption failures without throwing or naming the endpoint', async () => {
  const { subscription } = makeDevice('phone');
  const unreachable = () => Promise.reject(new TypeError(`failed for ${subscription.endpoint}`, { cause: Object.assign(new Error(), { code: 'ECONNREFUSED' }) }));
  assert.deepEqual(await sendWebPush(subscription, NOTICE, unreachable), { ok: false, gone: false, error: 'ECONNREFUSED' });
  const vague = () => Promise.reject(new TypeError(`failed for ${subscription.endpoint}`));
  assert.deepEqual(await sendWebPush(subscription, NOTICE, vague), { ok: false, gone: false, error: 'TypeError' });

  const offCurve = { ...subscription, keys: { ...subscription.keys, p256dh: Buffer.alloc(65, 1).toString('base64url') } };
  const encryption = await sendWebPush(offCurve, NOTICE, unreachable);
  assert.ok(!encryption.ok);
  assert.match(encryption.error, /^could not encrypt the notification/);
  assert.equal(JSON.stringify(encryption).includes('secret-phone'), false);

  const stored = getRawValue(VAPID_KEYS_KEY) ?? '';
  setRawValue(VAPID_KEYS_KEY, '{');
  assert.deepEqual(await sendWebPush(subscription, NOTICE, unreachable), { ok: false, gone: false, error: 'the stored push keys are not valid' });
  setRawValue(VAPID_KEYS_KEY, stored);
});
