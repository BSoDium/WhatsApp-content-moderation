import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-moderation-pipeline.test.sqlite';

const { handleBurst } = await import('./moderation-pipeline.ts');
const { getAuditLog, logMessage } = await import('../store/audit-log.ts');
const { getClassifierTrace } = await import('../store/classifier-traces.ts');
const { createBlock, getActiveBlock } = await import('../store/blocks.ts');
const { addMonitored, setEscalationEnabled, setContext } = await import('../store/monitored-contacts.ts');
const { getDb } = await import('../store/db.ts');
const { setSetting } = await import('../store/settings.ts');
const { getStrikeCount } = await import('../store/strikes.ts');

setSetting('STRIKE_THRESHOLD', '2');
setSetting('WARNING_MESSAGE', 'TEST_FALLBACK_WARNING');
// Off so back-to-back bursts each earn their own strike; the cooldown itself has its own tests below.
setSetting('STRIKE_COOLDOWN_MS', '0');
// Off by default here so the bulk of this suite exercises real
// delete/warn/strike/block behavior; shadow mode itself is covered by its
// own test below, which flips this back on for the duration of that test.
setSetting('SHADOW_MODE', '0');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

const okPass = async () => ({ ok: true, flagged: false, category: 'none', reason: 'fine' });
const okFlag = async () => ({ ok: true, flagged: true, category: 'harassment', reason: 'bad' });
const okWarning = async () => ({ ok: true, text: 'Stop that — this is an automated system and you will be blocked.' });
const noopActions = {
  deleteForMe: async () => {},
  sendWarning: async () => {},
  block: async () => {},
  generateWarning: okWarning,
};

async function handleTwoViolations(contactId, actions) {
  await handleBurst(burst(contactId, ['bad one']), actions);
  return handleBurst(burst(contactId, ['bad two']), actions);
}

function burst(contactId, texts) {
  return {
    contactId,
    messages: texts.map((text, i) => ({ text, key: { id: `${contactId}-${i}` }, timestamp: Date.now() })),
  };
}

test('classifier ok:false fails open: no strike, no action, logged as classifier_error', async () => {
  const contact = 'alice@s.whatsapp.net';
  const classify = async () => ({ ok: false, error: 'Ollama unreachable' });
  let deleteForMeCalled = false;

  const { strikeCount } = await handleBurst(burst(contact, ['hello']), {
    ...noopActions,
    deleteForMe: async () => {
      deleteForMeCalled = true;
    },
    classify,
  });

  assert.equal(strikeCount, 0);
  assert.equal(deleteForMeCalled, false);
  const [entry] = getAuditLog(contact);
  assert.equal(entry.action, 'classifier_error');
});

test('shadow mode classifies and logs a flagged message but takes no action', async () => {
  const contact = 'shadow@s.whatsapp.net';
  let acted = false;
  const shadowActions = {
    deleteForMe: async () => {
      acted = true;
    },
    sendWarning: async () => {
      acted = true;
    },
    block: async () => {
      acted = true;
    },
    generateWarning: okWarning,
  };

  setSetting('SHADOW_MODE', '1');
  try {
    const { strikeCount } = await handleBurst(burst(contact, ['bad message']), { ...shadowActions, classify: okFlag });

    assert.equal(strikeCount, 0);
    assert.equal(acted, false);
    const [entry] = getAuditLog(contact);
    assert.equal(entry.action, 'shadow');
  } finally {
    setSetting('SHADOW_MODE', '0');
  }
});

test("a monitored contact's roster context is passed to classify as contactContext", async () => {
  const contact = 'ivy@s.whatsapp.net';
  addMonitored(contact);
  setContext(contact, 'This is my landlord — be lenient about payment disputes.');
  const seenInputs = [];
  const classify = async (input) => {
    seenInputs.push(input);
    return okPass();
  };

  await handleBurst(burst(contact, ['when is rent due?']), { ...noopActions, classify });

  assert.equal(seenInputs.length, 1);
  assert.equal(seenInputs[0].contactContext, 'This is my landlord — be lenient about payment disputes.');
});

test("the user's names reach classify: the WhatsApp profile name until one is saved", async () => {
  const contact = 'names-contact@s.whatsapp.net';
  const seenNames = [];
  const actions = {
    ...noopActions,
    profileName: () => 'Sam Rivers',
    classify: async ({ userNames }) => {
      seenNames.push(userNames);
      return okPass();
    },
  };

  await handleBurst(burst(contact, ['hello']), actions);
  setSetting('USER_NAMES', 'Sam, Sammy');
  await handleBurst(burst(contact, ['hello again']), actions);
  setSetting('USER_NAMES', '');

  assert.deepEqual(seenNames, [['Sam Rivers'], ['Sam', 'Sammy']]);
});

test('a contact with no roster context passes contactContext: undefined to classify', async () => {
  const contact = 'jack@s.whatsapp.net';
  addMonitored(contact);
  const seenInputs = [];
  const classify = async (input) => {
    seenInputs.push(input);
    return okPass();
  };

  await handleBurst(burst(contact, ['hey']), { ...noopActions, classify });

  assert.equal(seenInputs[0].contactContext, undefined);
});

test('a passed message logs action: none and leaves the strike count alone', async () => {
  const contact = 'bob@s.whatsapp.net';

  const { strikeCount } = await handleBurst(burst(contact, ['hey there']), { ...noopActions, classify: okPass });

  assert.equal(strikeCount, 0);
  const [entry] = getAuditLog(contact);
  assert.equal(entry.action, 'none');
});

test('a flagged message deletes+warns with the generated text, records a strike, and logs both the "them" and "me" rows', async () => {
  const contact = 'carol@s.whatsapp.net';
  const deleted = [];
  const warned = [];

  const { strikeCount } = await handleBurst(burst(contact, ['bad message']), {
    deleteForMe: async (jid) => deleted.push(jid),
    sendWarning: async (jid, text) => warned.push({ jid, text }),
    block: async () => {},
    classify: okFlag,
    generateWarning: okWarning,
  });

  assert.equal(strikeCount, 1);
  assert.deepEqual(deleted, [contact]);
  assert.deepEqual(warned, [{ jid: contact, text: (await okWarning()).text }]);

  const log = getAuditLog(contact);
  assert.equal(log.length, 2);
  const [warningRow, flaggedRow] = log; // newest first
  assert.equal(warningRow.direction, 'me');
  assert.equal(warningRow.action, 'warning_sent');
  assert.equal(warningRow.message, (await okWarning()).text);
  assert.equal(flaggedRow.direction, 'them');
  assert.equal(flaggedRow.action, 'delete+warn');
});

test('warning generation failing open falls back to the static WARNING_MESSAGE, and the warning is still sent', async () => {
  const contact = 'judy@s.whatsapp.net';
  const warned = [];

  await handleBurst(burst(contact, ['bad message']), {
    deleteForMe: async () => {},
    sendWarning: async (jid, text) => warned.push(text),
    block: async () => {},
    classify: okFlag,
    generateWarning: async () => ({ ok: false, error: 'Ollama unreachable' }),
  });

  assert.deepEqual(warned, ['TEST_FALLBACK_WARNING']);
  const [warningRow] = getAuditLog(contact);
  assert.equal(warningRow.message, 'TEST_FALLBACK_WARNING');
});

test('deleteForMe throwing logs delete_failed and does not record a strike', async () => {
  const contact = 'dave@s.whatsapp.net';

  const { strikeCount } = await handleBurst(burst(contact, ['bad message']), {
    deleteForMe: async () => {
      throw new Error('chatModify failed');
    },
    sendWarning: async () => {},
    block: async () => {},
    classify: okFlag,
    generateWarning: okWarning,
  });

  assert.equal(strikeCount, 0);
  const [entry] = getAuditLog(contact);
  assert.equal(entry.action, 'delete_failed');
});

test('sendWarning throwing (deleteForMe succeeding) logs warn_failed distinctly, not a generic action_failed', async () => {
  const contact = 'dave2@s.whatsapp.net';
  const deleted = [];

  const { strikeCount } = await handleBurst(burst(contact, ['bad message']), {
    deleteForMe: async (jid) => deleted.push(jid),
    sendWarning: async () => {
      throw new Error('sendMessage failed');
    },
    block: async () => {},
    classify: okFlag,
    generateWarning: okWarning,
  });

  assert.deepEqual(deleted, [contact]);
  assert.equal(strikeCount, 0);
  const [entry] = getAuditLog(contact);
  assert.equal(entry.action, 'warn_failed');
});

test('crossing STRIKE_THRESHOLD triggers block()', async () => {
  const contact = 'erin@s.whatsapp.net';
  addMonitored(contact); // escalation defaults to enabled once a contact is actually on the roster
  let blockedJid;

  // STRIKE_THRESHOLD=2 (set at the top of this file) — two flagged bursts cross it.
  await handleTwoViolations(contact, {
    deleteForMe: async () => {},
    sendWarning: async () => {},
    block: async (jid) => {
      blockedJid = jid;
    },
    classify: okFlag,
    generateWarning: okWarning,
  });

  assert.equal(blockedJid, contact);
  assert.ok(getActiveBlock(contact));
});

test('STRIKE_THRESHOLD is captured once per burst, so a mid-burst change does not affect this burst\'s block decision', async () => {
  const contact = 'mallory@s.whatsapp.net';
  addMonitored(contact);
  let blockCalled = false;

  // Simulates an operator raising STRIKE_THRESHOLD in the Settings panel
  // while this burst is still being processed — the second burst's
  // flagged message still crosses the threshold captured at the start of the burst (2),
  // even though the setting has since changed to something no longer
  // crossed by strikeCount=2.
  const generateWarning = async (input) => {
    setSetting('STRIKE_THRESHOLD', '100');
    return okWarning(input);
  };

  const actions = {
    deleteForMe: async () => {},
    sendWarning: async () => {},
    block: async () => {
      blockCalled = true;
    },
    classify: okFlag,
  };
  await handleBurst(burst(contact, ['bad one']), { ...actions, generateWarning: okWarning });
  await handleBurst(burst(contact, ['bad two']), { ...actions, generateWarning });

  assert.equal(blockCalled, true);
  assert.ok(getActiveBlock(contact));

  setSetting('STRIKE_THRESHOLD', '2'); // restore for every test after this one
});

test('a contact with an existing active block is not re-blocked', async () => {
  const contact = 'frank@s.whatsapp.net';
  createBlock(contact, Date.now() + 60_000);
  let blockCalled = false;

  await handleTwoViolations(contact, {
    deleteForMe: async () => {},
    sendWarning: async () => {},
    block: async () => {
      blockCalled = true;
    },
    classify: okFlag,
    generateWarning: okWarning,
  });

  assert.equal(blockCalled, false);
});

test('escalation disabled: strikes/delete/warn/audit-log still happen, but block() is never called', async () => {
  const contact = 'heidi@s.whatsapp.net';
  addMonitored(contact);
  setEscalationEnabled(contact, false);
  let blockCalled = false;

  const { strikeCount } = await handleTwoViolations(contact, {
    deleteForMe: async () => {},
    sendWarning: async () => {},
    block: async () => {
      blockCalled = true;
    },
    classify: okFlag,
    generateWarning: okWarning,
  });

  assert.equal(strikeCount, 2);
  assert.equal(blockCalled, false);
  assert.equal(getActiveBlock(contact), undefined);
  const log = getAuditLog(contact);
  assert.ok(log.some((row) => row.action === 'delete+warn'));
});

test('a contact with no roster row at all (e.g. removed mid-burst) fails toward not blocking', async () => {
  const contact = 'ivan@s.whatsapp.net';
  let blockCalled = false;

  const { strikeCount } = await handleTwoViolations(contact, {
    deleteForMe: async () => {},
    sendWarning: async () => {},
    block: async () => {
      blockCalled = true;
    },
    classify: okFlag,
    generateWarning: okWarning,
  });

  assert.equal(strikeCount, 2);
  assert.equal(blockCalled, false);
  assert.equal(getActiveBlock(contact), undefined);
});

test('bursts for the same contact are serialized: a slow classify does not let a second burst interleave', async () => {
  const contact = 'grace@s.whatsapp.net';
  const order = [];
  let releaseFirst;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });

  const first = handleBurst(burst(contact, ['first']), {
    ...noopActions,
    classify: async () => {
      order.push('first-start');
      await firstGate;
      order.push('first-end');
      return okPass();
    },
  });

  // Give the first burst a chance to actually start before queuing the second.
  await new Promise((resolve) => setImmediate(resolve));

  const second = handleBurst(burst(contact, ['second']), {
    ...noopActions,
    classify: async () => {
      order.push('second-start');
      return okPass();
    },
  });

  releaseFirst();
  await Promise.all([first, second]);

  assert.deepEqual(order, ['first-start', 'first-end', 'second-start']);
});

test('several flagged messages in one burst earn one strike and one warning, but are all deleted', async () => {
  const contact = 'burst-flood@s.whatsapp.net';
  const deleted = [];
  const warned = [];

  const { strikeCount } = await handleBurst(burst(contact, ['bad one', 'bad two', 'bad three']), {
    ...noopActions,
    deleteForMe: async (jid, key) => deleted.push(key.id),
    sendWarning: async (jid, text) => warned.push(text),
    classify: okFlag,
  });

  assert.equal(strikeCount, 1);
  assert.equal(deleted.length, 3);
  assert.equal(warned.length, 1);
  const actions = getAuditLog(contact).map((row) => row.action);
  assert.equal(actions.filter((action) => action === 'delete+warn').length, 1);
  assert.equal(actions.filter((action) => action === 'delete').length, 2);
});

test('a flagged burst within STRIKE_COOLDOWN_MS of the last warning is deleted without a new strike or warning', async () => {
  const contact = 'cooldown@s.whatsapp.net';
  const warned = [];
  const actions = { ...noopActions, sendWarning: async (jid, text) => warned.push(text), classify: okFlag };

  setSetting('STRIKE_COOLDOWN_MS', '60000');
  try {
    await handleBurst(burst(contact, ['first']), actions);
    const { strikeCount } = await handleBurst(burst(contact, ['second']), actions);

    assert.equal(strikeCount, 1);
    assert.equal(warned.length, 1);
    assert.equal(getAuditLog(contact)[0].action, 'delete');
  } finally {
    setSetting('STRIKE_COOLDOWN_MS', '0');
  }
});

test('a failing deleteForMe on a cooldown-covered message logs delete_failed and still adds no strike', async () => {
  const contact = 'cooldown-fail@s.whatsapp.net';
  setSetting('STRIKE_COOLDOWN_MS', '60000');
  try {
    await handleBurst(burst(contact, ['first']), { ...noopActions, classify: okFlag });
    const { strikeCount } = await handleBurst(burst(contact, ['second']), {
      ...noopActions,
      deleteForMe: async () => {
        throw new Error('chatModify failed');
      },
      classify: okFlag,
    });

    assert.equal(strikeCount, 1);
    assert.equal(getAuditLog(contact)[0].action, 'delete_failed');
  } finally {
    setSetting('STRIKE_COOLDOWN_MS', '0');
  }
});

test('a clean burst after a violation does not erase its strike', async () => {
  const contact = 'decay@s.whatsapp.net';
  await handleTwoViolations(contact, { ...noopActions, classify: okFlag });

  const { strikeCount } = await handleBurst(burst(contact, ['ok', 'fine', 'thanks']), { ...noopActions, classify: okPass });

  assert.equal(strikeCount, 2);
});

test('the warning that comes with the blocking strike is told what it may say about blocking', async () => {
  const seen = [];
  const generateWarning = async (input) => {
    seen.push(input.blockOutlook);
    return { ok: true, text: 'warned' };
  };
  const contacts = ['blockflag-on@s.whatsapp.net', 'blockflag-off@s.whatsapp.net'];
  addMonitored(contacts[0]);
  addMonitored(contacts[1]);
  setEscalationEnabled(contacts[1], false);

  for (const contact of contacts) {
    await handleTwoViolations(contact, { ...noopActions, classify: okFlag, generateWarning });
  }

  assert.deepEqual(seen, ['countdown', 'blocking', 'never', 'never']);
});

test('a removed message is passed to the next classification as removed, in the same burst and the next one', async () => {
  const contact = 'followup@s.whatsapp.net';
  const seenHistories = [];
  const classify = async ({ message, history }) => {
    seenHistories.push(history.map((m) => ({ text: m.text, removedAs: m.removedAs })));
    return message === 'first' ? okFlag() : okPass();
  };

  await handleBurst(burst(contact, ['first', 'second']), { ...noopActions, classify });
  await handleBurst(burst(contact, ['third']), { ...noopActions, classify });

  assert.equal(seenHistories[1].find((m) => m.text === 'first')?.removedAs, 'harassment');
  assert.ok(seenHistories[2].some((m) => m.text === 'first' && m.removedAs === 'harassment'));
  assert.equal(seenHistories[2].find((m) => m.text === 'second')?.removedAs, undefined);
});

test('one warning is generated for a whole burst, told how many messages went and why, after every deletion', async () => {
  const contact = 'incident@s.whatsapp.net';
  const order = [];
  const seen = [];
  const classify = async ({ message }) => ({ ok: true, flagged: true, category: 'harassment', reason: `reason for ${message}` });

  await handleBurst(burst(contact, ['bad one', 'bad two', 'bad three']), {
    ...noopActions,
    deleteForMe: async () => order.push('delete'),
    sendWarning: async () => order.push('warn'),
    classify,
    generateWarning: async (input) => {
      seen.push(input);
      return { ok: true, text: 'warned' };
    },
  });

  assert.deepEqual(order, ['delete', 'delete', 'delete', 'warn']);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].deletedCount, 3);
  assert.deepEqual(
    seen[0].reasons.map((r) => r.reason),
    ['reason for bad one', 'reason for bad two', 'reason for bad three'],
  );
});

test('a burst whose only flagged message could not be deleted generates no warning', async () => {
  const contact = 'incident-delete-failed@s.whatsapp.net';
  let generated = false;

  await handleBurst(burst(contact, ['bad']), {
    ...noopActions,
    deleteForMe: async () => {
      throw new Error('chatModify failed');
    },
    classify: okFlag,
    generateWarning: async () => {
      generated = true;
      return { ok: true, text: 'warned' };
    },
  });

  assert.equal(generated, false);
});

test('the deleted opener is in the audit log before the warning is generated, and relabelled once it is sent', async () => {
  const contact = 'audit-first@s.whatsapp.net';
  let actionsWhileGenerating;

  await handleBurst(burst(contact, ['bad']), {
    ...noopActions,
    classify: okFlag,
    generateWarning: async () => {
      actionsWhileGenerating = getAuditLog(contact).map((row) => row.action);
      return { ok: true, text: 'warned' };
    },
  });

  assert.deepEqual(actionsWhileGenerating, ['delete']);
  assert.deepEqual(getAuditLog(contact).map((row) => row.action).sort(), ['delete+warn', 'warning_sent']);
});

const MINUTE_MS = 60_000;

function seedLine(contactId, direction, message, action, createdAt) {
  logMessage({ contactId, direction, message, classification: { ok: true, flagged: action === 'delete', category: action === 'delete' ? 'harassment' : 'none', reason: 'seed' }, action, createdAt });
}

test('a reply the user sent after the burst began is not shown as earlier context', async () => {
  const contact = 'replied-later@s.whatsapp.net';
  const sent = Date.now() - MINUTE_MS;
  seedLine(contact, 'me', 'before', 'outgoing', sent - MINUTE_MS);
  seedLine(contact, 'me', 'after', 'outgoing', sent + 20_000);
  let seen;
  const classify = async ({ history }) => {
    seen = history.map((m) => m.text);
    return okPass();
  };

  await handleBurst({ contactId: contact, messages: [{ text: 'hello', key: { id: 'k' }, timestamp: sent }] }, { ...noopActions, classify });

  assert.deepEqual(seen, ['before']);
});

test('a removal older than the context window no longer marks the history as removed', async () => {
  const contact = 'stale-removal@s.whatsapp.net';
  const now = Date.now();
  seedLine(contact, 'them', 'long ago', 'delete', now - 60 * MINUTE_MS);
  seedLine(contact, 'them', 'just now', 'delete', now - MINUTE_MS);
  let seen;
  const classify = async ({ history }) => {
    seen = history.map((m) => ({ text: m.text, removedAs: m.removedAs }));
    return okPass();
  };

  await handleBurst(burst(contact, ['hello']), { ...noopActions, classify });

  assert.deepEqual(seen, [
    { text: 'long ago', removedAs: undefined },
    { text: 'just now', removedAs: 'harassment' },
  ]);
});

test('a stale block on file is resynced before the threshold-crossing warning and again before blocking', async () => {
  const contact = 'stale-block@s.whatsapp.net';
  addMonitored(contact);
  setEscalationEnabled(contact, true);
  createBlock(contact, Date.now() + 3_600_000);
  const synced = [];
  const actions = { ...noopActions, classify: okFlag, syncBlock: async (jid) => void synced.push(jid) };

  await handleTwoViolations(contact, actions);

  assert.ok(synced.length >= 2 && synced.every((jid) => jid === contact));
});

test('a backlog missed during an outage deletes every flagged message for a single strike and warning', async () => {
  const contact = 'backlog@s.whatsapp.net';
  const hoursAgo = (hours: number) => Date.now() - hours * 60 * 60 * 1000;
  const deleted: unknown[] = [];
  let warnings = 0;

  const { strikeCount } = await handleBurst(
    {
      contactId: contact,
      messages: [9, 6, 3].map((hours, i) => ({ text: `bad ${i}`, key: { id: `m${i}` }, timestamp: hoursAgo(hours), missed: true })),
    },
    {
      ...noopActions,
      classify: okFlag,
      deleteForMe: async (_contactId, key) => deleted.push(key.id),
      sendWarning: async () => { warnings += 1; },
    },
  );

  assert.deepEqual(deleted, ['m0', 'm1', 'm2']);
  assert.equal(warnings, 1);
  assert.equal(strikeCount, 1);
  assert.equal(getActiveBlock(contact), undefined);
});

test("each missed message is judged with the history of its own moment, including the user's replies in between", async () => {
  const contact = 'backlog-history@s.whatsapp.net';
  const start = Date.now() - 6 * 60 * 60 * 1000;
  const HOUR = 60 * 60 * 1000;
  logMessage({
    contactId: contact,
    direction: 'me',
    message: 'my reply',
    classification: { ok: true, flagged: false, category: 'outgoing', reason: 'sent by the user' },
    action: 'outgoing',
    createdAt: start + HOUR,
  });
  const seen: { text: string; removedAs?: string }[][] = [];

  await handleBurst(
    {
      contactId: contact,
      messages: [
        { text: 'first', key: { id: 'a' }, timestamp: start, missed: true },
        { text: 'second', key: { id: 'b' }, timestamp: start + 2 * HOUR, missed: true },
      ],
    },
    {
      ...noopActions,
      classify: async ({ message, history }) => {
        seen.push(history.map(({ text, removedAs }) => ({ text, removedAs })));
        return message === 'first' ? okFlag() : okPass();
      },
    },
  );

  assert.deepEqual(seen, [
    [],
    [
      { text: 'first', removedAs: undefined },
      { text: 'my reply', removedAs: undefined },
    ],
  ]);
});

test('a strike is never kept without its logged warning, which undoing it depends on', async () => {
  const contact = 'atomic-strike@s.whatsapp.net';
  getDb().exec("CREATE TRIGGER fail_warnings BEFORE INSERT ON audit_log WHEN NEW.action = 'warning_sent' BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  try {
    await assert.rejects(handleBurst(burst(contact, ['bad']), { ...noopActions, classify: okFlag }));
  } finally {
    getDb().exec('DROP TRIGGER fail_warnings');
  }

  assert.equal(getStrikeCount(contact), 0);
  assert.deepEqual(getAuditLog(contact).map((row) => row.action), ['delete']);
});

test('debug mode keeps the model calls behind each message, failures included, and nothing when off', async () => {
  const contactId = 'traced@s.whatsapp.net';
  const exchange = { purpose: 'verdict', backend: 'ollama', request: { model: 'm' }, reply: null, reasoning: null, answeredBy: null, error: 'timeout', durationMs: 5 };
  const classify = async (_input, { onExchange }) => {
    onExchange?.(exchange);
    return { ok: false, error: 'timeout' };
  };

  await handleBurst(burst(contactId, ['before']), { ...noopActions, classify });
  setSetting('CLASSIFIER_DEBUG', '1');
  await handleBurst(burst(contactId, ['during']), { ...noopActions, classify });
  setSetting('CLASSIFIER_DEBUG', '0');

  const traces = Object.fromEntries(getAuditLog(contactId).map((row) => [row.message, getClassifierTrace(row.id)]));
  assert.deepEqual(traces, { before: null, during: [exchange] });
});

test("a merged contact's other number gets the removal and the warning, and the person gets the strike", async () => {
  const [person, chatId] = ['person@s.whatsapp.net', 'second-number@s.whatsapp.net'];
  const reached: string[] = [];

  await handleBurst({ ...burst(person, ['bad']), chatId }, {
    ...noopActions,
    classify: okFlag,
    deleteForMe: async (jid) => void reached.push(jid),
    sendWarning: async (jid) => void reached.push(jid),
  });

  assert.deepEqual(reached, [chatId, chatId]);
  assert.equal(getStrikeCount(person), 1);
  assert.equal(getStrikeCount(chatId), 0);
  assert.ok(getAuditLog(person).every((row) => row.chat_id === chatId));
});
