import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DemoBackend } from './backend';
import { ingestFlagged } from './engine';
import { createSeededBackend } from './history';
import { FLAGGED_INCOMING } from './messages';
import { DEMO_PEOPLE } from './people';
import { createRandom } from './random';

const NOW = Date.UTC(2026, 8, 30, 12, 0, 0);

function firstMonitored(kind: string) {
  const person = DEMO_PEOPLE.find((candidate) => candidate.kind === kind && candidate.monitored);
  if (!person) throw new Error(`no monitored ${kind} in the demo roster`);
  return person;
}

describe('seeded demo backend', () => {
  const backend = createSeededBackend(NOW);

  it('builds a large, consistent history', () => {
    const { entries } = backend.auditPage(new URLSearchParams({ limit: '200' }));
    expect(backend.stats(NOW).totalLogged).toBeGreaterThan(500);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
  });

  it('pages through the whole log without gaps or repeats', () => {
    const seen = new Set<number>();
    let before: number | null = null;
    do {
      const params: URLSearchParams = new URLSearchParams({ limit: '100' });
      if (before !== null) params.set('before', String(before));
      const page = backend.auditPage(params);
      for (const entry of page.entries) {
        expect(seen.has(entry.id)).toBe(false);
        seen.add(entry.id);
      }
      before = page.nextBefore;
    } while (before !== null);
    expect(seen.size).toBe(backend.stats(NOW).totalLogged);
  });

  it('leaves at least one contact blocked and one paused for the screenshots', () => {
    const roster = backend.listRoster(NOW);
    expect(roster.some((entry) => entry.block)).toBe(true);
    expect(roster.some((entry) => entry.paused)).toBe(true);
  });

  it('gives every contact photo a distinct face', () => {
    const urls = DEMO_PEOPLE.flatMap((person) => (person.portraitUrl ? [person.portraitUrl] : []));
    expect(urls.length).toBeGreaterThan(20);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('only uses fictional phone numbers', () => {
    for (const person of DEMO_PEOPLE) expect(person.id).toMatch(/^3363998\d{4}@s\.whatsapp\.net$/);
  });
});

describe('strike engine', () => {
  it('blocks a contact after the strike threshold and ends the block when it expires', () => {
    const backend = new DemoBackend(NOW);
    backend.setSetting('SHADOW_MODE', '0');
    const person = firstMonitored('spammer');
    const random = createRandom(1);
    const template = FLAGGED_INCOMING.spammer[0];
    const strikeGapMs = backend.settingNumber('STRIKE_COOLDOWN_MS') + 1000;

    for (let strike = 0; strike < backend.settingNumber('STRIKE_THRESHOLD'); strike++) {
      ingestFlagged(backend, person.id, template, NOW + strike * strikeGapMs, random);
    }
    const blocked = backend.contact(person.id)?.block;
    expect(blocked).not.toBeNull();

    backend.expireBlocks((blocked?.unblockAt ?? NOW) + 1);
    expect(backend.contact(person.id)?.block).toBeNull();
  });

  it('grows repeat blocks from the real unblock time and resets after a long gap', () => {
    const hourMs = 60 * 60 * 1000;
    const backend = new DemoBackend(NOW);
    backend.setSetting('SHADOW_MODE', '0');
    backend.setSetting('BLOCK_BACKOFF', '1');
    const person = firstMonitored('spammer');
    const random = createRandom(1);
    const template = FLAGGED_INCOMING.spammer[0];
    const strikeGapMs = backend.settingNumber('STRIKE_COOLDOWN_MS') + 1000;
    const threshold = backend.settingNumber('STRIKE_THRESHOLD');

    function blockLengthFrom(start: number): number {
      let at = start;
      for (let strike = 0; strike < threshold; strike++) {
        at = start + strike * strikeGapMs;
        ingestFlagged(backend, person.id, template, at, random);
      }
      return (backend.contact(person.id)?.block?.unblockAt ?? 0) - at;
    }

    const first = blockLengthFrom(NOW);
    expect(first).toBeGreaterThanOrEqual(3 * hourMs * 0.75);
    expect(first).toBeLessThanOrEqual(3 * hourMs * 1.25);

    backend.runOverride(person.id, 'unblock', NOW + hourMs);
    const second = blockLengthFrom(NOW + 2 * hourMs);
    expect(second).toBeGreaterThanOrEqual(6 * hourMs * 0.75);
    expect(second).toBeLessThanOrEqual(6 * hourMs * 1.25);

    const resetMs = backend.settingNumber('BLOCK_BACKOFF_RESET_MS');
    backend.runOverride(person.id, 'unblock', NOW + 3 * hourMs);
    const afterReset = blockLengthFrom(NOW + 3 * hourMs + resetMs + hourMs);
    expect(afterReset).toBeLessThanOrEqual(3 * hourMs * 1.25);
  });

  it('keeps a block with no end date until it is lifted by hand', () => {
    const backend = new DemoBackend(NOW);
    const person = firstMonitored('friend');
    backend.blockByHand(person.id, null, NOW);
    backend.expireBlocks(NOW + 365 * 24 * 60 * 60 * 1000);
    expect(backend.contact(person.id)?.block).toEqual({ unblockAt: null });
    backend.runOverride(person.id, 'unblock', NOW);
    expect(backend.contact(person.id)?.block).toBeNull();
  });

  it('logs a grouped delete, not a new strike, inside the cooldown', () => {
    const backend = new DemoBackend(NOW);
    backend.setSetting('SHADOW_MODE', '0');
    const person = firstMonitored('harasser');
    const random = createRandom(2);
    const template = FLAGGED_INCOMING.harasser[0];

    ingestFlagged(backend, person.id, template, NOW, random);
    ingestFlagged(backend, person.id, template, NOW + 30_000, random);

    expect(backend.contact(person.id)?.strikeCount).toBe(1);
    const actions = backend.auditPage(new URLSearchParams()).entries.map((entry) => entry.action);
    expect(actions).toContain('delete');
  });

  it('changes nothing but the log in shadow mode', () => {
    const backend = new DemoBackend(NOW);
    backend.setSetting('SHADOW_MODE', '1');
    const person = firstMonitored('scammer');

    ingestFlagged(backend, person.id, FLAGGED_INCOMING.scammer[0], NOW, createRandom(3));

    expect(backend.contact(person.id)?.strikeCount).toBe(0);
    expect(backend.auditPage(new URLSearchParams()).entries[0].action).toBe('shadow');
  });
});

function backendWithStrikes(count: number) {
  const backend = new DemoBackend(NOW);
  backend.setSetting('SHADOW_MODE', '0');
  backend.setSetting('STRIKE_COOLDOWN_MS', '0');
  const person = firstMonitored('spammer');
  for (let i = 0; i < count; i++) ingestFlagged(backend, person.id, FLAGGED_INCOMING.spammer[0], NOW + i * 60_000, createRandom(1));
  const actions = () => backend.auditPage(new URLSearchParams()).entries.map((entry) => entry.action);
  const flagged = backend.auditPage(new URLSearchParams()).entries.find((entry) => entry.action === 'delete+warn');
  const state = backend.contact(person.id);
  if (!flagged || !state) throw new Error('no strike-opening entry was logged');
  return { backend, state, flagged, actions };
}

describe('feedback', () => {
  it('gives the strike and the warning back for a wrong removal, once', () => {
    const { backend, state, flagged, actions } = backendWithStrikes(1);

    const result = backend.giveFeedback(flagged.id, 'false_positive', 'banter', NOW);

    expect(result).toMatchObject({ ok: true, body: { feedback: { kind: 'false_positive', note: 'banter', undo: { strikeReverted: true, messageRestored: 'done', warningWithdrawn: 'done', contactUnblocked: null } } } });
    expect(state.strikeCount).toBe(0);
    expect(actions()).toEqual(['warning_withdrawn', 'delete+warn']);
    expect(backend.giveFeedback(flagged.id, 'false_positive', undefined, NOW)).toMatchObject({ ok: false, status: 409 });
    expect(backend.removeFeedback(flagged.id)).toMatchObject({ ok: false, status: 409 });
  });

  it('lifts the block the message set off, and keeps the other strikes', () => {
    const threshold = new DemoBackend(NOW).settingNumber('STRIKE_THRESHOLD');
    const { backend, state, flagged } = backendWithStrikes(threshold);
    expect(state.block).not.toBeNull();

    expect(backend.giveFeedback(flagged.id, 'false_positive', undefined, NOW)).toMatchObject({ body: { feedback: { undo: { contactUnblocked: 'done' } } } });

    expect(state.block).toBeNull();
    expect(state.strikeCount).toBe(threshold - 1);
  });

  it('leaves a block changed by hand in place', () => {
    const { backend, state, flagged } = backendWithStrikes(new DemoBackend(NOW).settingNumber('STRIKE_THRESHOLD'));
    backend.blockByHand(flagged.contactId, null, NOW);

    backend.giveFeedback(flagged.id, 'false_positive', undefined, NOW);

    expect(state.block).toEqual({ unblockAt: null });
  });

  it('records agreement without undoing anything, and takes it back', () => {
    const { backend, state, flagged } = backendWithStrikes(1);

    expect(backend.giveFeedback(flagged.id, 'confirmed_flag', undefined, NOW)).toMatchObject({ body: { feedback: { undo: null } } });
    expect(state.strikeCount).toBe(1);
    expect(backend.removeFeedback(flagged.id)).toMatchObject({ ok: true });
    expect(flagged.feedback).toBeNull();
  });

  it('refuses a kind that does not match the verdict', () => {
    const { backend, flagged } = backendWithStrikes(1);

    expect(backend.giveFeedback(flagged.id, 'false_negative', undefined, NOW)).toMatchObject({ ok: false, status: 422 });
  });
});

describe('rule suggestions', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('needs feedback, then scores the rule on it', () => {
    const { backend, flagged } = backendWithStrikes(1);
    backend.ruleSuggestions.start('global');
    expect(backend.ruleSuggestions.status().suggestion).toMatchObject({ status: 'failed', noFeedback: true });

    backend.giveFeedback(flagged.id, 'false_positive', undefined, NOW);
    expect(backend.ruleSuggestions.start(flagged.contactId)).toBe(true);
    expect(backend.ruleSuggestions.start('global')).toBe(false);
    vi.runAllTimers();

    expect(backend.ruleSuggestions.status().suggestion).toMatchObject({ status: 'ready', scope: flagged.contactId, backtest: { summary: { labelled: 1, correctBefore: 0, correctNow: 1 } } });
  });

  it('shows the rule before testing it, on messages rated in the seeded history', () => {
    const { ruleSuggestions } = createSeededBackend(NOW);
    ruleSuggestions.start('global');
    expect(ruleSuggestions.status().suggestion).toMatchObject({ status: 'running', rated: 20, others: 12, rule: null, test: null });

    vi.advanceTimersToNextTimer();
    expect(ruleSuggestions.status().suggestion).toMatchObject({ status: 'running', rule: { currentRule: expect.any(String) }, test: { backtest: { ratedOutcomes: [] } } });
    vi.runAllTimers();
    expect(ruleSuggestions.status().suggestion).toMatchObject({ status: 'ready', backtest: { summary: { labelled: 20, correctNow: 19, checkedUnlabelled: 12 } } });
  });

  it('stops for good when cancelled', () => {
    const { backend, flagged } = backendWithStrikes(1);
    backend.giveFeedback(flagged.id, 'confirmed_flag', undefined, NOW);
    backend.ruleSuggestions.start('global');
    backend.ruleSuggestions.discard();
    vi.runAllTimers();

    expect(backend.ruleSuggestions.status().suggestion).toBeNull();
  });
});

describe('merging contacts', () => {
  const [first, second] = DEMO_PEOPLE.filter(({ name }) => name === 'Océane Lacroix').map(({ id }) => id);
  const historyOf = (backend: DemoBackend, contactId: string) => backend.auditPage(new URLSearchParams({ contactId, limit: '200' })).entries;

  it('shows one contact with both histories, and gives each number its own back', () => {
    const backend = createSeededBackend(NOW);
    const before = [historyOf(backend, first), historyOf(backend, second)].map((entries) => entries.map(({ id }) => id));
    expect(before[1].length).toBeGreaterThan(0);

    expect(backend.merge(first, second)).toMatchObject({ ok: true, body: { numbers: [first, second] } });
    expect(backend.listContacts(NOW).some(({ id }) => id === second)).toBe(false);
    const merged = historyOf(backend, second);
    expect(merged).toHaveLength(before[0].length + before[1].length);
    expect(new Set(merged.map(({ chatId }) => chatId))).toEqual(new Set([first, second]));

    expect(backend.separate(first, second)).toMatchObject({ ok: true });
    expect([first, second].map((id) => historyOf(backend, id).map((entry) => entry.id))).toEqual(before);
    expect(historyOf(backend, first).every(({ chatId }) => chatId === null)).toBe(true);
  });

  it('refuses the same contact twice and a number that is not merged', () => {
    const backend = createSeededBackend(NOW);
    expect(backend.separate(first, second)).toMatchObject({ ok: false, status: 409 });
    backend.merge(first, second);
    expect(backend.merge(second, first)).toMatchObject({ ok: false, status: 409 });
  });
});
