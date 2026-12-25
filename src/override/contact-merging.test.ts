import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-contact-merging.test.sqlite';

const { createContactMerging } = await import('./contact-merging.ts');
const { createBlock, getActiveBlock } = await import('../store/blocks.ts');
const { numbersOf } = await import('../store/contact-links.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

function setUp({ blockFails = false } = {}) {
  const blocked: string[] = [];
  const paused = new Set<string>();
  const merging = createContactMerging({
    block: async (contactId) => {
      if (blockFails) throw new Error('not connected');
      blocked.push(contactId);
    },
    isPaused: (contactId) => paused.has(contactId),
    pause: async (contactId) => paused.add(contactId),
    resume: async (contactId) => paused.delete(contactId),
  });
  return { blocked, paused, merging };
}

test('blocks nobody when neither contact is blocked', async () => {
  const { blocked, merging } = setUp();
  assert.deepEqual(await merging.merge('a1@s.whatsapp.net', 'a2@s.whatsapp.net'), { ok: true, numbers: ['a1@s.whatsapp.net', 'a2@s.whatsapp.net'] });
  assert.deepEqual(blocked, []);
});

test('blocks the other number when one of them is blocked, whichever it is', async () => {
  for (const [person, other, active] of [['b1', 'b2', 'b2'], ['b3', 'b4', 'b3']].map((ids) => ids.map((id) => `${id}@s.whatsapp.net`))) {
    const { blocked, merging } = setUp();
    createBlock(active, Date.now() + 60_000);
    assert.ok((await merging.merge(person, other)).ok);
    assert.deepEqual(blocked, [active === person ? other : person]);
    assert.ok(getActiveBlock(person));
  }
});

test('leaves the contacts separate when that block fails', async () => {
  const { merging } = setUp({ blockFails: true });
  createBlock('c1@s.whatsapp.net', null);
  const outcome = await merging.merge('c1@s.whatsapp.net', 'c2@s.whatsapp.net');
  assert.equal(outcome.ok, false);
  assert.deepEqual(numbersOf('c1@s.whatsapp.net'), ['c1@s.whatsapp.net']);
});

test('merging the same pair both ways at once succeeds only once', async () => {
  const { merging } = setUp();
  const outcomes = await Promise.all([merging.merge('d1@s.whatsapp.net', 'd2@s.whatsapp.net'), merging.merge('d2@s.whatsapp.net', 'd1@s.whatsapp.net')]);
  assert.deepEqual(outcomes.map(({ ok }) => ok), [true, false]);
});

test('separating carries a pause over, and merging leaves none behind', async () => {
  const { paused, merging } = setUp();
  paused.add('e2@s.whatsapp.net');
  await merging.merge('e1@s.whatsapp.net', 'e2@s.whatsapp.net');
  assert.equal(paused.size, 0);
  paused.add('e1@s.whatsapp.net');
  assert.ok((await merging.separate('e2@s.whatsapp.net')).ok);
  assert.ok(paused.has('e2@s.whatsapp.net'));
  assert.equal((await merging.separate('e2@s.whatsapp.net')).ok, false);
});
