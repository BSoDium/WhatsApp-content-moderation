import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { WASocket } from '@whiskeysockets/baileys';
import { createDeliveryWatchdog } from './delivery-watchdog.ts';

const STALLED_AFTER_MS = 1000;
const MIN_UNDELIVERED = 3;

function setup() {
  let time = 0;
  const watchdog = createDeliveryWatchdog({ minUndelivered: MIN_UNDELIVERED, stalledAfterMs: STALLED_AFTER_MS, now: () => time });
  const ws = new EventEmitter();
  const ev = new EventEmitter();
  const attach = () => watchdog.attach({ ws, ev } as unknown as WASocket);
  attach();
  return {
    watchdog,
    attach,
    advance: (ms: number) => { time += ms; },
    receive: (count: number, content: object[] = [{ tag: 'enc', attrs: { type: 'msg' } }]) => {
      for (let i = 0; i < count; i += 1) ws.emit('CB:message', { tag: 'message', attrs: {}, content });
    },
    deliver: (message: object | null) => ev.emit('messages.upsert', { type: 'notify', messages: [{ key: {}, message }] }),
  };
}

test('a quiet account is never stalled', () => {
  const { watchdog, advance } = setup();
  advance(STALLED_AFTER_MS * 100);
  assert.equal(watchdog.stalledSince(), null);
});

test('reports a stall from the first message that never came through', () => {
  const { watchdog, advance, receive } = setup();
  advance(10);
  receive(MIN_UNDELIVERED);
  assert.equal(watchdog.stalledSince(), null);
  advance(STALLED_AFTER_MS);
  assert.equal(watchdog.stalledSince(), 10);
});

test('one or two lost messages are not a stall', () => {
  const { watchdog, advance, receive } = setup();
  receive(MIN_UNDELIVERED - 1);
  advance(STALLED_AFTER_MS);
  assert.equal(watchdog.stalledSince(), null);
});

test('a delivered message clears it, an undecryptable one does not', () => {
  const { watchdog, advance, receive, deliver } = setup();
  receive(MIN_UNDELIVERED);
  deliver(null);
  advance(STALLED_AFTER_MS);
  assert.equal(watchdog.stalledSince(), 0);
  deliver({ conversation: 'hi' });
  assert.equal(watchdog.stalledSince(), null);
});

test('ignores messages a linked device can never read', () => {
  const { watchdog, advance, receive } = setup();
  receive(MIN_UNDELIVERED, [{ tag: 'unavailable', attrs: { type: 'view_once' } }]);
  receive(MIN_UNDELIVERED, [{ tag: 'enc', attrs: { type: 'msmsg' } }]);
  advance(STALLED_AFTER_MS);
  assert.equal(watchdog.stalledSince(), null);
});

test('a new socket starts from zero', () => {
  const { watchdog, attach, advance, receive } = setup();
  receive(MIN_UNDELIVERED);
  attach();
  advance(STALLED_AFTER_MS);
  assert.equal(watchdog.stalledSince(), null);
});
