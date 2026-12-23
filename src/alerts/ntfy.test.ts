import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-ntfy.test.sqlite';

const { sendAlert, ALERT_URL_KEY } = await import('./ntfy.ts');
const { sendTestNoticeOnUrlChange } = await import('./test-notice.ts');
const { readHealthRecord, writeHealthRecord } = await import('./health-record.ts');
const { setSetting, setRawValue } = await import('../store/settings.ts');

const NOTICE = { title: 'Title', body: 'Body', urgent: true };

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

async function withTopic(status: number, run: (url: string, requests: object[]) => Promise<void>) {
  const requests: object[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ url: req.url, title: req.headers.title, priority: req.headers.priority, body });
    res.writeHead(status).end('{}');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/topic`, requests);
  } finally {
    server.close();
  }
}

test('does nothing while no URL is set', async () => {
  assert.deepEqual(await sendAlert(NOTICE), { ok: true });
});

test('posts the notice to the configured topic', async () => {
  await withTopic(200, async (url, requests) => {
    setSetting(ALERT_URL_KEY, url);
    assert.deepEqual(await sendAlert(NOTICE), { ok: true });
    assert.deepEqual(requests, [{ url: '/topic', title: 'Title', priority: 'urgent', body: 'Body' }]);
  });
});

test('reports a refusal, an unreachable server and an invalid URL without throwing or naming the topic', async () => {
  await withTopic(403, async (url) => {
    setSetting(ALERT_URL_KEY, url);
    assert.deepEqual(await sendAlert(NOTICE), { ok: false, error: 'the notification server answered 403' });
  });
  assert.deepEqual(await sendAlert(NOTICE), { ok: false, error: 'ECONNREFUSED' });
  setSetting(ALERT_URL_KEY, 'my-secret-topic');
  assert.deepEqual(await sendAlert(NOTICE), { ok: false, error: 'the notification URL is not a valid URL' });
});

test('sends a test notice only when the URL changes to a non-blank value', () => {
  setSetting(ALERT_URL_KEY, '');
  const sent: string[] = [];
  const unsubscribe = sendTestNoticeOnUrlChange(async ({ title }) => {
    sent.push(title);
    return { ok: true };
  });
  setSetting('STRIKE_THRESHOLD', '4');
  setSetting(ALERT_URL_KEY, 'https://ntfy.example/topic');
  setSetting(ALERT_URL_KEY, 'https://ntfy.example/topic');
  setSetting(ALERT_URL_KEY, '');
  unsubscribe();
  assert.deepEqual(sent, ['Disconnection alerts are on']);
});

test('the health record survives a round trip and an unreadable value', () => {
  assert.deepEqual(readHealthRecord(), { lastHealthyAt: null, alertedKinds: [] });
  writeHealthRecord({ lastHealthyAt: 5, alertedKinds: ['stalled'] });
  assert.deepEqual(readHealthRecord(), { lastHealthyAt: 5, alertedKinds: ['stalled'] });
  setRawValue('WHATSAPP_HEALTH', '{');
  assert.deepEqual(readHealthRecord(), { lastHealthyAt: null, alertedKinds: [] });
});
