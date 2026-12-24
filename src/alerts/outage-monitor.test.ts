import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { WhatsAppStatus } from '../whatsapp/connection-state.ts';
import type { AlertNotice, SendResult } from './ntfy.ts';
import type { HealthRecord } from './health-record.ts';
import { createOutageMonitor } from './outage-monitor.ts';

const CHECK_MS = 30_000;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const START = 1_000_000_000;

function setup(initial: HealthRecord = { lastHealthyAt: null, alertedKinds: [] }) {
  let time = START;
  let state = { status: 'connecting' as WhatsAppStatus, since: time, statusCode: null };
  let stalledSince: number | null = null;
  let result: SendResult = { ok: true };
  let stored = initial;
  const sent: AlertNotice[] = [];
  let changes = 0;
  const create = () =>
    createOutageMonitor({
      getConnectionState: () => state,
      getStalledSince: () => stalledSince,
      record: { read: () => stored, write: (next) => { stored = next; } },
      notify: async (notice) => {
        if (result.ok) sent.push(notice);
        return result;
      },
      onChange: () => { changes += 1; },
      now: () => time,
    });
  let monitor = create();
  return {
    sent,
    titles: () => sent.map(({ title }) => title),
    changes: () => changes,
    outage: () => monitor.getOutage(),
    set: (status: WhatsAppStatus) => { state = { status, since: time, statusCode: null }; },
    stall: (since: number | null) => { stalledSince = since; },
    failSending: (fail: boolean) => { result = fail ? { ok: false, error: 'ENOTFOUND' } : { ok: true }; },
    skip: (ms: number) => { time += ms; },
    restart: () => { state = { status: 'connecting', since: time, statusCode: null }; monitor = create(); },
    run: async (ms: number) => {
      for (const end = time + ms; time < end;) {
        time += CHECK_MS;
        await monitor.check();
      }
    },
  };
}

async function setupHealthy() {
  const env = setup();
  env.set('open');
  await env.run(5 * MINUTE_MS);
  return env;
}

test('a normal start and a brief drop send nothing', async () => {
  const env = await setupHealthy();
  env.set('reconnecting');
  await env.run(2 * MINUTE_MS);
  env.set('open');
  await env.run(5 * MINUTE_MS);
  assert.deepEqual(env.sent, []);
  assert.equal(env.outage(), null);
  assert.equal(env.changes(), 0);
});

test('a lasting drop alerts once, then reports the recovery', async () => {
  const env = await setupHealthy();
  env.set('reconnecting');
  await env.run(HOUR_MS);
  assert.deepEqual(env.titles(), ['WhatsApp is disconnected']);
  assert.equal(env.sent[0].urgent, true);
  assert.equal(env.outage()?.kind, 'disconnected');
  env.set('open');
  await env.run(2 * MINUTE_MS);
  assert.deepEqual(env.titles(), ['WhatsApp is disconnected', 'WhatsApp is connected again']);
  assert.match(env.sent[1].body, /1 h 1 min/);
  assert.equal(env.outage(), null);
});

test('a connection that keeps opening and dropping still alerts', async () => {
  const env = await setupHealthy();
  for (let i = 0; i < 12; i += 1) {
    env.set('reconnecting');
    env.set('open');
    await env.run(CHECK_MS);
  }
  assert.deepEqual(env.titles(), ['WhatsApp is disconnected']);
});

test('a logout alerts on the first check', async () => {
  const env = await setupHealthy();
  env.set('logged-out');
  await env.run(CHECK_MS);
  assert.deepEqual(env.titles(), ['WhatsApp was logged out']);
});

test('a disconnection that turns into a logout alerts again', async () => {
  const env = await setupHealthy();
  env.set('reconnecting');
  await env.run(10 * MINUTE_MS);
  env.set('logged-out');
  await env.run(10 * MINUTE_MS);
  assert.deepEqual(env.titles(), ['WhatsApp is disconnected', 'WhatsApp was logged out']);
});

test('an open connection that stopped delivering alerts, dated from the first lost message', async () => {
  const env = await setupHealthy();
  const since = START + MINUTE_MS;
  env.stall(since);
  await env.run(CHECK_MS);
  assert.deepEqual(env.titles(), ['WhatsApp stopped delivering messages']);
  assert.deepEqual(env.outage(), { kind: 'stalled', since });
});

test('a failed alert is retried until it goes out', async () => {
  const env = await setupHealthy();
  env.failSending(true);
  env.set('reconnecting');
  await env.run(10 * MINUTE_MS);
  assert.deepEqual(env.sent, []);
  env.failSending(false);
  await env.run(2 * CHECK_MS);
  assert.deepEqual(env.titles(), ['WhatsApp is disconnected']);
});

test('if the alert could never be sent, only the recovery is', async () => {
  const env = await setupHealthy();
  env.failSending(true);
  env.set('reconnecting');
  await env.run(10 * MINUTE_MS);
  env.failSending(false);
  env.set('open');
  await env.run(2 * MINUTE_MS);
  assert.deepEqual(env.titles(), ['WhatsApp is connected again']);
});

test('time spent with the app down counts, and is reported as a recovery only', async () => {
  const env = await setupHealthy();
  env.skip(3 * HOUR_MS);
  env.restart();
  env.set('open');
  await env.run(5 * MINUTE_MS);
  assert.deepEqual(env.titles(), ['WhatsApp is connected again']);
  assert.match(env.sent[0].body, /3 h 1 min/);
});

test('a restart during an outage neither repeats the alert nor loses the recovery', async () => {
  const env = await setupHealthy();
  env.set('logged-out');
  await env.run(CHECK_MS);
  env.restart();
  env.set('logged-out');
  await env.run(10 * MINUTE_MS);
  assert.deepEqual(env.titles(), ['WhatsApp was logged out']);
  assert.equal(env.outage()?.kind, 'logged-out');
  env.set('open');
  await env.run(2 * MINUTE_MS);
  assert.deepEqual(env.titles(), ['WhatsApp was logged out', 'WhatsApp is connected again']);
});

test('restarts every two minutes, as the DNS watchdog causes, do not postpone the alert forever', async () => {
  const env = await setupHealthy();
  for (let i = 0; i < 6; i += 1) {
    env.restart();
    env.set('reconnecting');
    await env.run(1.5 * MINUTE_MS);
  }
  assert.deepEqual(env.titles(), ['WhatsApp is disconnected']);
});
