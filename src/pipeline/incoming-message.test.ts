import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { rmSync } from 'node:fs';
import { makeEventBuffer } from '@whiskeysockets/baileys';
import pino from 'pino';
import type { BaileysEventEmitter, WASocket } from '@whiskeysockets/baileys';

process.env.DB_PATH = 'data/test-incoming-message.test.sqlite';

const { extractIncomingMessage } = await import('./incoming-message.ts');
const { extractOutgoingMessage } = await import('./outgoing-message.ts');
const { resolveDelivery } = await import('./delivery.ts');
const { trackReplayedMessages } = await import('../whatsapp/replayed-messages.ts');
const { setSetting } = await import('../store/settings.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const TARGET = 'target@s.whatsapp.net';

function baseMsg(overrides = {}) {
  return {
    key: { remoteJid: TARGET, fromMe: false, id: 'ABC' },
    message: { conversation: 'hello' },
    messageTimestamp: 1700000000,
    ...overrides,
  };
}

test('accepts a plain text message', () => {
  const result = extractIncomingMessage(baseMsg());
  assert.deepEqual(result, { text: 'hello', key: baseMsg().key, timestamp: 1700000000 * 1000 });
});

test('extracts extendedTextMessage text when conversation is absent', () => {
  const msg = baseMsg({ message: { extendedTextMessage: { text: 'quoted reply' } } });
  const result = extractIncomingMessage(msg);
  assert.equal(result.text, 'quoted reply');
});

test('rejects our own echoes and stale messages, even with allowSelf', () => {
  for (const delivery of ['echo', 'stale'] as const) {
    assert.equal(extractIncomingMessage(baseMsg(), false, delivery), null);
    assert.equal(extractIncomingMessage(baseMsg(), true, delivery), null);
  }
});

test('marks a message that was missed during an outage', () => {
  assert.equal(extractIncomingMessage(baseMsg(), false, 'missed')?.missed, true);
  assert.equal(extractIncomingMessage(baseMsg(), false, 'live')?.missed, undefined);
});

test('rejects a message with no message payload', () => {
  const msg = baseMsg({ message: undefined });
  assert.equal(extractIncomingMessage(msg), null);
});

test('rejects our own message unless allowSelf is set', () => {
  const msg = baseMsg({ key: { remoteJid: TARGET, fromMe: true, id: 'X' } });
  assert.equal(extractIncomingMessage(msg, false), null);
  assert.equal(extractIncomingMessage(msg, true).text, 'hello');
});

test('rejects a message with no extractable text (e.g. media only)', () => {
  const msg = baseMsg({ message: { imageMessage: {} } });
  assert.equal(extractIncomingMessage(msg), null);
});

test('defaults type to "notify" and allowSelf to false when omitted', () => {
  assert.equal(extractIncomingMessage(baseMsg()).text, 'hello');
  const ownMsg = baseMsg({ key: { remoteJid: TARGET, fromMe: true, id: 'X' } });
  assert.equal(extractIncomingMessage(ownMsg), null);
});

const HOUR_MS = 60 * 60 * 1000;
const NOW = 1_700_000_000_000;

function trackStanzas(...stanzas: Record<string, string>[]) {
  const ws = new EventEmitter();
  const replayedAt = trackReplayedMessages({ ws } as unknown as WASocket);
  for (const attrs of stanzas) ws.emit('CB:message', { tag: 'message', attrs });
  return replayedAt;
}

test('only messages WhatsApp held back count as replayed, with the time its server recorded', () => {
  const replayedAt = trackStanzas({ id: 'HELD', t: '1700000000', offline: '0' }, { id: 'LIVE', t: '1700000000' });

  assert.equal(replayedAt('HELD'), 1_700_000_000_000);
  assert.equal(replayedAt('LIVE'), null);
  assert.equal(replayedAt('OUR-OWN-WARNING'), null);
  assert.equal(replayedAt(undefined), null);
});

test('a held-back message is missed inside the catch-up window and stale from its end on', () => {
  assert.equal(resolveDelivery('append', NOW - HOUR_MS, NOW), 'missed');
  assert.equal(resolveDelivery('append', NOW - 24 * HOUR_MS + 1, NOW), 'missed');
  assert.equal(resolveDelivery('append', NOW - 24 * HOUR_MS, NOW), 'stale');
  assert.equal(resolveDelivery('notify', NOW - 48 * HOUR_MS, NOW), 'stale', 'content recovered from the phone afterwards');
  assert.equal(resolveDelivery('append', NOW + 5000, NOW), 'missed', 'a server clock slightly ahead of ours');
});

test('a catch-up window of 0 leaves every held-back message alone, but not live ones', () => {
  setSetting('MISSED_MESSAGE_MAX_AGE_MS', '0');
  try {
    assert.equal(resolveDelivery('append', NOW, NOW), 'stale');
    assert.equal(resolveDelivery('append', NOW + 5000, NOW), 'stale');
    assert.equal(resolveDelivery('notify', null, NOW), 'live');
  } finally {
    setSetting('MISSED_MESSAGE_MAX_AGE_MS', String(24 * HOUR_MS));
  }
});

test("an append that wasn't held back is our own echo", () => {
  assert.equal(resolveDelivery('append', null, NOW), 'echo');
});

test("the user's own replies sent during an outage are kept as context, the bot's warnings are not", () => {
  const own = baseMsg({ key: { remoteJid: TARGET, fromMe: true, id: 'OWN' } });
  assert.equal(extractOutgoingMessage(own, 'missed')?.text, 'hello');
  assert.equal(extractOutgoingMessage(own, 'echo'), null);
  assert.equal(extractIncomingMessage(own, false, 'missed'), null);
});

test('a message edited during the outage yields the edited text once Baileys has merged the two', () => {
  const ev = makeEventBuffer(pino({ level: 'silent' })) as BaileysEventEmitter & { buffer: () => void; flush: () => boolean };
  const texts: (string | undefined)[] = [];
  ev.on('messages.upsert', ({ messages }) => texts.push(...messages.map((msg) => extractIncomingMessage(msg, false, 'missed')?.text)));

  ev.buffer();
  ev.emit('messages.upsert', { messages: [baseMsg()], type: 'append' });
  ev.emit('messages.update', [{ key: baseMsg().key, update: { message: { editedMessage: { message: { conversation: 'edited' } } } } }]);
  ev.flush();

  assert.deepEqual(texts, ['edited']);
});
