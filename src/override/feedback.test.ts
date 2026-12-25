import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-feedback.test.sqlite';

const { handleBurst } = await import('../pipeline/moderation-pipeline.ts');
const { createFeedback } = await import('./feedback.ts');
const { viewFeedback } = await import('./feedback-view.ts');
const { getAuditLog } = await import('../store/audit-log.ts');
const { createBlock, getActiveBlock, markUnblocked, setUnblockAt } = await import('../store/blocks.ts');
const { addMonitored } = await import('../store/monitored-contacts.ts');
const { setSetting } = await import('../store/settings.ts');
const { getStrikeCount } = await import('../store/strikes.ts');

setSetting('SHADOW_MODE', '0');
setSetting('STRIKE_THRESHOLD', '2');
setSetting('STRIKE_COOLDOWN_MS', '0');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

let warningCount = 0;

async function burst(contactId: string, texts: string[], overrides: Record<string, unknown> = {}): Promise<number[]> {
  addMonitored(contactId);
  await handleBurst(
    { contactId, messages: texts.map((text, i) => ({ text, key: { id: `m${i}` }, timestamp: Date.now() })) },
    {
      deleteForMe: async () => {},
      sendWarning: async () => ({ key: { id: `W${++warningCount}`, fromMe: true } }),
      block: async () => {},
      classify: async () => ({ ok: true, flagged: true, category: 'insult', reason: 'rude' }),
      generateWarning: async () => ({ ok: true, text: 'Removed.' }),
      ...overrides,
    } as never,
  );
  const rows = getAuditLog(contactId).filter((row) => row.direction === 'them');
  return rows.sort((a, b) => a.id - b.id).slice(-texts.length).map((row) => row.id);
}

function whatsApp(options: { answerWaitMs?: number } = {}) {
  const calls: string[] = [];
  const state = { online: true };
  const record = (call: string) => {
    if (!state.online) throw new Error('Connection Closed');
    calls.push(call);
  };
  const feedback = createFeedback({
    sendToSelf: async (text) => record(`restore ${text.split('\n').at(-1)}`),
    deleteForEveryone: async (_contactId, id) => record(`withdraw ${id}`),
    unblock: async () => record('unblock'),
    contactName: () => 'Alice',
    ...options,
  });
  return { calls, state, feedback };
}

function undoOf(contactId: string, id: number) {
  const entry = getAuditLog(contactId).find((row) => row.id === id);
  assert.ok(entry);
  return viewFeedback([entry]).get(id)?.undo;
}

test('a wrong removal is undone: strike, warning and block go, and the text comes back', async () => {
  const contact = 'full@s.whatsapp.net';
  await burst(contact, ['first']);
  const [id] = await burst(contact, ['second']);
  assert.ok(getActiveBlock(contact), 'the second strike blocks');
  const { calls, feedback } = whatsApp();

  assert.ok((await feedback.give(id, 'false_positive')).ok);

  assert.deepEqual(calls, ['unblock', `withdraw W${warningCount}`, 'restore second']);
  assert.equal(getActiveBlock(contact), undefined);
  assert.equal(getStrikeCount(contact), 1);
  assert.deepEqual(undoOf(contact, id), { strikeReverted: true, messageRestored: 'done', warningWithdrawn: 'done', contactUnblocked: 'done', keepingStrike: 0 });
});

test('undoing an earlier strike lifts the block a later one set off', async () => {
  const contact = 'earlier@s.whatsapp.net';
  const [id] = await burst(contact, ['first']);
  await burst(contact, ['second']);
  const { feedback } = whatsApp();

  await feedback.give(id, 'false_positive');

  assert.equal(getActiveBlock(contact), undefined);
});

test('a block the operator changed by hand stays', async () => {
  const contact = 'by-hand@s.whatsapp.net';
  await burst(contact, ['first']);
  const [id] = await burst(contact, ['second']);
  setUnblockAt(getActiveBlock(contact)?.id ?? -1, null);
  const { calls, feedback } = whatsApp();

  await feedback.give(id, 'false_positive');

  const active = getActiveBlock(contact);
  assert.ok(active);
  assert.equal(calls.includes('unblock'), false);
  assert.equal(undoOf(contact, id)?.contactUnblocked, null);
  assert.equal(undoOf(contact, id)?.warningWithdrawn, 'pending', 'a blocked contact would not get the deletion');

  markUnblocked(active.id);
  await feedback.retryPending();
  assert.equal(calls.at(-1), `withdraw W${warningCount}`);
  assert.equal(undoOf(contact, id)?.warningWithdrawn, 'done');
});

test('one of two messages under a warning is restored alone, and the warning goes with the last', async () => {
  const contact = 'shared@s.whatsapp.net';
  const [first, second] = await burst(contact, ['one', 'two']);
  const { calls, feedback } = whatsApp();

  await feedback.give(first, 'false_positive');
  assert.deepEqual(calls, ['restore one']);
  assert.equal(undoOf(contact, first)?.keepingStrike, 1);
  assert.equal(getStrikeCount(contact), 1);

  await feedback.give(second, 'false_positive');
  assert.deepEqual(calls.slice(1), [`withdraw W${warningCount}`, 'restore two']);
  assert.deepEqual(undoOf(contact, first), { strikeReverted: true, messageRestored: 'done', warningWithdrawn: 'done', contactUnblocked: null, keepingStrike: 0 });
});

test('what WhatsApp could not do stays pending and is finished once, on reconnect', async () => {
  const contact = 'offline@s.whatsapp.net';
  await burst(contact, ['first']);
  const [id] = await burst(contact, ['second']);
  const { calls, state, feedback } = whatsApp();
  state.online = false;

  assert.ok((await feedback.give(id, 'false_positive')).ok);
  assert.ok(getActiveBlock(contact), 'an unconfirmed unblock is never recorded');
  assert.deepEqual(undoOf(contact, id), { strikeReverted: true, messageRestored: 'pending', warningWithdrawn: 'pending', contactUnblocked: 'pending', keepingStrike: 0 });

  state.online = true;
  await feedback.retryPending();
  await feedback.retryPending();
  assert.deepEqual(calls, ['unblock', `withdraw W${warningCount}`, 'restore second']);
  assert.equal(getStrikeCount(contact), 1);
  assert.equal((await feedback.give(id, 'false_positive')).ok, false, 'nothing is left to undo');
});

test('finishing an old undo never lifts a block that came after it', async () => {
  const contact = 'later-block@s.whatsapp.net';
  const [id] = await burst(contact, ['one']);
  const { calls, state, feedback } = whatsApp();
  state.online = false;
  await feedback.give(id, 'false_positive');
  createBlock(contact, null, id + 100);

  state.online = true;
  await feedback.retryPending();

  assert.ok(getActiveBlock(contact));
  assert.deepEqual(calls, ['restore one']);
});

test('a WhatsApp call that hangs does not hold the answer, and is not made twice', async () => {
  const contact = 'hang@s.whatsapp.net';
  const [id] = await burst(contact, ['one']);
  let finish = () => {};
  let sends = 0;
  const feedback = createFeedback({
    sendToSelf: () => {
      sends++;
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    },
    deleteForEveryone: async () => {},
    unblock: async () => {},
    contactName: () => 'Alice',
    answerWaitMs: 20,
  });

  assert.ok((await feedback.give(id, 'false_positive')).ok);
  assert.equal(undoOf(contact, id)?.messageRestored, 'pending');
  await feedback.give(id, 'false_positive');

  finish();
  await Promise.all(feedback.pendingUndos());
  assert.equal(sends, 1);
  assert.equal(undoOf(contact, id)?.messageRestored, 'done');
});

test('a second tap while the first is still running does nothing twice', async () => {
  const contact = 'double@s.whatsapp.net';
  const [id] = await burst(contact, ['one']);
  const { calls, feedback } = whatsApp();

  await Promise.all([feedback.give(id, 'false_positive'), feedback.give(id, 'false_positive')]);

  assert.deepEqual(calls, [`withdraw W${warningCount}`, 'restore one']);
});

test('agreeing with a removal sends nothing', async () => {
  const contact = 'agree@s.whatsapp.net';
  const [id] = await burst(contact, ['one']);
  const { calls, feedback } = whatsApp();

  assert.ok((await feedback.give(id, 'confirmed_flag')).ok);

  assert.deepEqual(calls, []);
  assert.equal(undoOf(contact, id), null);
});

test('messages restored while the warning is being written get no warning and no strike', async () => {
  const contact = 'early@s.whatsapp.net';
  const { feedback } = whatsApp();
  const sent: string[] = [];

  await burst(contact, ['one'], {
    generateWarning: async () => {
      const [row] = getAuditLog(contact);
      await feedback.give(row.id, 'false_positive');
      return { ok: true, text: 'Removed.' };
    },
    sendWarning: async (_contactId: string, text: string) => sent.push(text),
  });

  assert.deepEqual(sent, []);
  assert.equal(getStrikeCount(contact), 0);
});

test('the next message is not judged as a follow-up of a restored one, and comes with the feedback', async () => {
  const contact = 'learn@s.whatsapp.net';
  const [id] = await burst(contact, ['gros bisous']);
  const { feedback } = whatsApp();
  await feedback.give(id, 'false_positive', 'just friendly');

  let input: { history: { removedAs?: string }[]; reviewed: unknown } | undefined;
  await burst(contact, ['bisous'], {
    classify: async (given: typeof input) => {
      input = structuredClone(given);
      return { ok: true, flagged: false, category: 'none', reason: '' };
    },
  });

  assert.equal(input?.history.length, 1, 'the withdrawn warning is left out');
  assert.equal(input?.history[0].removedAs, undefined);
  assert.deepEqual(input?.reviewed, [{ text: 'gros bisous', acceptable: true, mistake: true, note: 'just friendly' }]);
});

test('messages restored while the warning is being sent get the warning withdrawn, no strike and no block', async () => {
  const contact = 'mid-send@s.whatsapp.net';
  await burst(contact, ['first']);
  const { calls, feedback } = whatsApp();
  let blocked = 0;

  const [id] = await burst(contact, ['second'], {
    sendWarning: async () => {
      const row = getAuditLog(contact).find((entry) => entry.message === 'second');
      await feedback.give(row?.id ?? -1, 'false_positive');
      return { key: { id: `W${++warningCount}`, fromMe: true } };
    },
    block: async () => blocked++,
  });
  assert.equal(getStrikeCount(contact), 1);
  assert.equal(blocked, 0);

  await feedback.retryPending();
  assert.deepEqual(calls, ['restore second', `withdraw W${warningCount}`]);
  assert.deepEqual(undoOf(contact, id), { strikeReverted: true, messageRestored: 'done', warningWithdrawn: 'done', contactUnblocked: null, keepingStrike: 0 });
});

test('a warning that became withdrawable while an undo was running is withdrawn by the same retry', async () => {
  const contact = 'mid-restore@s.whatsapp.net';
  let finishRestore = () => {};
  const withdrawn: string[] = [];
  const feedback = createFeedback({
    sendToSelf: () => new Promise<void>((resolve) => (finishRestore = resolve)),
    deleteForEveryone: async (_contactId, id) => withdrawn.push(id),
    unblock: async () => {},
    contactName: () => 'Alice',
    answerWaitMs: 5,
  });
  await burst(contact, ['one'], {
    sendWarning: async () => {
      await feedback.give(getAuditLog(contact)[0].id, 'false_positive');
      return { key: { id: `W${++warningCount}`, fromMe: true } };
    },
  });

  const retried = feedback.retryPending();
  finishRestore();
  await retried;

  assert.deepEqual(withdrawn, [`W${warningCount}`]);
});

test('a block goes once its own strike and the one that kept it in place are both undone', async () => {
  const contact = 'two-mistakes@s.whatsapp.net';
  await burst(contact, ['first']);
  const [cause] = await burst(contact, ['second']);
  const [later] = await burst(contact, ['third']);
  const { feedback } = whatsApp();

  await feedback.give(cause, 'false_positive');
  assert.ok(getActiveBlock(contact), 'two strikes still count');
  await feedback.give(later, 'false_positive');

  assert.equal(getActiveBlock(contact), undefined);
});

test('undoing a strike that came after the block leaves the block alone', async () => {
  const contact = 'after-block@s.whatsapp.net';
  await burst(contact, ['first']);
  await burst(contact, ['second']);
  const [later] = await burst(contact, ['third']);
  const { feedback } = whatsApp();

  await feedback.give(later, 'false_positive');

  assert.ok(getActiveBlock(contact));
});
