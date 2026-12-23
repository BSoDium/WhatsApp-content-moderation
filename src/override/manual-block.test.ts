import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-manual-block.test.sqlite';

const { blockManually } = await import('./manual-block.ts');
const { maybeBlockContact } = await import('../pipeline/escalation.ts');
const { runTick } = await import('../pipeline/unblock-scheduler.ts');
const { createBlock, getActiveBlock, getBlockHistory, getExpiredBlocks, markUnblocked } = await import('../store/blocks.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const DAY_MS = 24 * 60 * 60 * 1000;

function recorder() {
  const calls: string[] = [];
  return {
    calls,
    block: async (contactId: string) => {
      calls.push(contactId);
    },
  };
}

test('blocks on WhatsApp and records the chosen end exactly, without jitter', async () => {
  const contact = 'timed@s.whatsapp.net';
  const { calls, block } = recorder();
  const unblockAt = Date.now() + DAY_MS;

  assert.deepEqual(await blockManually(contact, unblockAt, { block }), { ok: true });

  assert.deepEqual(calls, [contact]);
  assert.equal(getActiveBlock(contact)?.unblock_at, unblockAt);
});

test('a block without an end date never comes due', async () => {
  const contact = 'no-end@s.whatsapp.net';
  await blockManually(contact, null, recorder());

  assert.equal(getActiveBlock(contact)?.unblock_at, null);
  assert.ok(!getExpiredBlocks(Date.now() + 1000 * 365 * DAY_MS).some((record) => record.contact_id === contact));
});

test('records nothing when WhatsApp refuses the block', async () => {
  const contact = 'refused@s.whatsapp.net';
  const outcome = await blockManually(contact, null, {
    block: async () => {
      throw new Error('not connected');
    },
  });

  assert.deepEqual(outcome, { ok: false, error: 'not connected' });
  assert.equal(getActiveBlock(contact), undefined);
});

test('moves the end of an existing block instead of blocking twice', async () => {
  const contact = 'extended@s.whatsapp.net';
  createBlock(contact, Date.now() + DAY_MS);
  const { calls, block } = recorder();

  await blockManually(contact, null, { block });
  assert.equal(getActiveBlock(contact)?.unblock_at, null);

  const unblockAt = Date.now() + 2 * DAY_MS;
  await blockManually(contact, unblockAt, { block });
  assert.equal(getActiveBlock(contact)?.unblock_at, unblockAt);

  assert.deepEqual(calls, []);
  assert.equal(getBlockHistory(contact).length, 1);
});

test('blocks again when the resync finds that the contact was unblocked from the phone', async () => {
  const contact = 'stale@s.whatsapp.net';
  const staleId = createBlock(contact, Date.now() + DAY_MS);
  const { calls, block } = recorder();

  await blockManually(contact, null, {
    block,
    syncBlock: async () => {
      markUnblocked(staleId);
    },
  });

  assert.deepEqual(calls, [contact]);
  assert.notEqual(getActiveBlock(contact)?.id, staleId);
});

test('a manual block and an automatic one at the same moment leave one record', async () => {
  const contact = 'race@s.whatsapp.net';
  const { calls, block } = recorder();

  await Promise.all([blockManually(contact, null, { block }), maybeBlockContact(contact, 3, 3, block)]);

  assert.deepEqual(calls, [contact]);
  assert.equal(getBlockHistory(contact).length, 1);
  assert.equal(getActiveBlock(contact)?.unblock_at, null);
});

test('the scheduler leaves a due block alone when its end is moved before it gets there', async () => {
  const slow = 'due-first@s.whatsapp.net';
  const moved = 'due-second@s.whatsapp.net';
  createBlock(slow, Date.now() - 1000);
  createBlock(moved, Date.now() - 1000);
  const unblocked: string[] = [];

  await runTick({
    unblock: async (contactId) => {
      unblocked.push(contactId);
      if (contactId === slow) await blockManually(moved, null, recorder());
    },
  });

  assert.deepEqual(unblocked, [slow]);
  assert.equal(getActiveBlock(moved)?.unblock_at, null);
});
