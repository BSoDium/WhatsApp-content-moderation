import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-person-block.test.sqlite';

const { blockPerson, unblockPerson } = await import('./person-block.ts');
const { mergeContacts } = await import('../store/contact-merge.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const [PERSON, OTHER] = ['person@s.whatsapp.net', 'other@s.whatsapp.net'];
mergeContacts(PERSON, OTHER);

function failingFor(...failing: string[]) {
  const reached: string[] = [];
  return {
    reached,
    action: async (jid: string) => {
      reached.push(jid);
      if (failing.includes(jid)) throw new Error('not connected');
    },
  };
}

test('blocks and unblocks every number', async () => {
  const { reached, action } = failingFor();
  await blockPerson(PERSON, action);
  await unblockPerson(PERSON, action);
  assert.deepEqual(reached, [PERSON, OTHER, PERSON, OTHER]);
});

test('counts as blocked when one number was blocked, and fails when none was', async () => {
  await blockPerson(PERSON, failingFor(PERSON).action);
  await assert.rejects(blockPerson(PERSON, failingFor(PERSON, OTHER).action), /not connected/);
});

test('an unblock that misses a number fails, after trying them all', async () => {
  const { reached, action } = failingFor(PERSON);
  await assert.rejects(unblockPerson(PERSON, action), /not connected/);
  assert.deepEqual(reached, [PERSON, OTHER]);
});
