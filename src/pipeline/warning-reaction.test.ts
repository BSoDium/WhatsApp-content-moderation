import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-warning-reaction.test.sqlite';

const { handleBurst } = await import('./moderation-pipeline.ts');
const { markWarningFalsePositive, ownThumbsDownTarget } = await import('./warning-reaction.ts');
const { getAuditLog, logMessage } = await import('../store/audit-log.ts');
const { getCorrectionsByAuditLogId } = await import('../store/corrections.ts');
const { addMonitored } = await import('../store/monitored-contacts.ts');
const { setSetting } = await import('../store/settings.ts');
const { getStrikeCount } = await import('../store/strikes.ts');

setSetting('SHADOW_MODE', '0');
setSetting('STRIKE_THRESHOLD', '5');
setSetting('STRIKE_COOLDOWN_MS', '0');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const flag = async () => ({ ok: true, flagged: true, category: 'harassment', reason: 'bad' });
const warning = async () => ({ ok: true, text: 'That message was removed.' });

async function warnedIncident(contactId: string, warningId: string): Promise<void> {
  addMonitored(contactId);
  await handleBurst(
    { contactId, messages: [{ text: 'bad', key: { id: `${warningId}-msg` }, timestamp: Date.now() }] },
    {
      deleteForMe: async () => {},
      sendWarning: async () => ({ key: { id: warningId, fromMe: true } }),
      block: async () => {},
      classify: flag,
      generateWarning: warning,
    } as never,
  );
}

function reaction(text: string, { targetFromMe = true, reactorFromMe = true } = {}) {
  return { key: { id: 'WARN', fromMe: targetFromMe, remoteJid: 'x@s.whatsapp.net' }, reaction: { text, key: { fromMe: reactorFromMe } } };
}

test('only the owner thumbs-downing their own message is picked up, in any skin tone', () => {
  assert.equal(ownThumbsDownTarget(reaction('👎')), 'WARN');
  assert.equal(ownThumbsDownTarget(reaction('👎🏽')), 'WARN');
  assert.equal(ownThumbsDownTarget(reaction('👍')), null);
  assert.equal(ownThumbsDownTarget(reaction('')), null, 'a removed reaction');
  assert.equal(ownThumbsDownTarget(reaction('👎', { reactorFromMe: false })), null, "the contact's reaction");
  assert.equal(ownThumbsDownTarget(reaction('👎', { targetFromMe: false })), null, "a reaction to the contact's message");
});

test('the sent warning is logged with its WhatsApp id', async () => {
  const contact = 'logged-id@s.whatsapp.net';
  await warnedIncident(contact, 'WARN-LOGGED');

  const warningRow = getAuditLog(contact).find((row) => row.action === 'warning_sent');

  assert.equal(warningRow?.wa_message_id, 'WARN-LOGGED');
});

test('a thumbs-down on a warning marks its opener as a false positive and gives the strike back', async () => {
  const contact = 'thumbs@s.whatsapp.net';
  await warnedIncident(contact, 'WARN-1');
  assert.equal(getStrikeCount(contact), 1);

  const result = markWarningFalsePositive(contact, 'WARN-1');

  assert.ok(result?.ok);
  assert.equal(result.correction.strike_reverted, 1);
  assert.equal(getStrikeCount(contact), 0);
  const opener = getAuditLog(contact).find((row) => row.action === 'delete+warn');
  assert.equal(getCorrectionsByAuditLogId([opener?.id ?? -1]).get(opener?.id ?? -1)?.kind, 'false_positive');
});

test('a second thumbs-down on the same warning changes nothing', async () => {
  const contact = 'twice-thumbs@s.whatsapp.net';
  await warnedIncident(contact, 'WARN-2');
  await warnedIncident(contact, 'WARN-3');

  markWarningFalsePositive(contact, 'WARN-3');
  const again = markWarningFalsePositive(contact, 'WARN-3');

  assert.equal(again?.ok === false && again.reason, 'already-marked');
  assert.equal(getStrikeCount(contact), 1);
});

test('a thumbs-down on any other message of yours, or on another contact\'s warning, does nothing', async () => {
  const contact = 'other@s.whatsapp.net';
  await warnedIncident(contact, 'WARN-4');
  logMessage({ contactId: contact, direction: 'me', message: 'hi', classification: { ok: true, flagged: false, category: 'none', reason: '' }, action: 'outgoing', waMessageId: 'PLAIN' });

  assert.equal(markWarningFalsePositive(contact, 'PLAIN'), null);
  assert.equal(markWarningFalsePositive('someone-else@s.whatsapp.net', 'WARN-4'), null);
  assert.equal(getStrikeCount(contact), 1);
});
