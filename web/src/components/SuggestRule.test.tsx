import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FIXTURE_RULE_SUGGESTION, FIXTURE_RULE_WRITING, fixtureRuleTesting } from '@/lib/fixtures';
import type { RuleSuggestion, RuleSuggestionStatus } from '@/lib/types';
import { SuggestRule } from './SuggestRule';

const READY: RuleSuggestion = { scope: 'global', ...FIXTURE_RULE_SUGGESTION };
const RUNNING: RuleSuggestion = { scope: 'global', ...fixtureRuleTesting(2) };
const SAVED = FIXTURE_RULE_SUGGESTION.currentRule;
const MINE = 'Flag insults and threats.';

let root: Root;
let suggestion: RuleSuggestion | null;
let failing: string | null;
let estimate: RuleSuggestionStatus['estimate'];
let requests: string[];
let announce: (topic: string) => void;

class FakeEventSource {
  onmessage: ((event: { data: string }) => void) | null = null;
  constructor() {
    announce = (topic) => this.onmessage?.({ data: topic });
  }
  close() {}
}

const MOVED_TO: Record<string, RuleSuggestion | null> = { POST: { scope: 'global', ...FIXTURE_RULE_WRITING }, DELETE: null };

async function fakeFetch(_path: string, { method = 'GET' }: RequestInit = {}): Promise<Response> {
  requests.push(method);
  if (failing === method) return Response.json({ error: 'the server said no' }, { status: 500 });
  if (method !== 'GET') suggestion = MOVED_TO[method];
  return Response.json({ apiHost: estimate && 'llm.example.com', estimate, suggestion });
}

function Editor({ initialDraft, savedRule }: { initialDraft: string | null; savedRule: string }) {
  const [draft, setDraft] = useState(initialDraft);
  return (
    <>
      <output>{draft ?? savedRule}</output>
      <SuggestRule scope="global" savedRule={savedRule} draft={draft} onDraft={setDraft} contactName={() => 'Alice'} />
    </>
  );
}

const show = (initial: RuleSuggestion | null, initialDraft: string | null = null, savedRule = SAVED) =>
  act(async () => {
    suggestion = initial;
    root.render(<Editor initialDraft={initialDraft} savedRule={savedRule} />);
  });

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find((each) => each.textContent === name);
  if (!found) throw new Error(`no "${name}" button`);
  return found;
}

const press = (name: string) =>
  act(async () => {
    button(name).focus();
    button(name).click();
  });
const serverMovesTo = (next: RuleSuggestion | null) =>
  act(async () => {
    suggestion = next;
    announce('rule-suggestion');
  });
const editor = () => document.querySelector('output')?.textContent;
const alertText = () => document.querySelector('[role="alert"]')?.textContent;

beforeEach(() => {
  requests = [];
  failing = null;
  estimate = null;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('fetch', fakeFetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('unsaved edits replaced by the suggestion can be brought back, and so can the suggestion', async () => {
  await show(READY, MINE);
  expect(document.body.textContent).toContain('Using it replaces your unsaved edits');

  await press('Use as draft');
  expect(editor()).toBe(FIXTURE_RULE_SUGGESTION.candidate);
  await press('Restore my edits');
  expect(editor()).toBe(MINE);
  await press('Use suggestion');
  expect(editor()).toBe(FIXTURE_RULE_SUGGESTION.candidate);
});

test('a suggestion that could not be discarded says so and cannot overwrite the edits it can bring back', async () => {
  await show(READY, MINE);
  failing = 'DELETE';
  await press('Use as draft');

  expect(alertText()).toContain('Not discarded. the server said no');
  expect(button('Use as draft').disabled).toBe(true);
  await press('Restore my edits');
  expect(editor()).toBe(MINE);
});

test('a failed cancel is shown while the run goes on', async () => {
  await show(RUNNING);
  failing = 'DELETE';
  await press('Cancel');
  expect(alertText()).toContain('Not cancelled.');
  expect(button('Cancel')).toBeDefined();
});

test('the rule can be read while it is tested, and the marks stay as the result', async () => {
  await show({ scope: 'global', ...FIXTURE_RULE_WRITING });
  expect(document.body.textContent).toContain('Writing a rule');
  expect(document.querySelector('[role="progressbar"]')).toBeNull();

  await serverMovesTo(RUNNING);
  expect(document.body.textContent).toContain(`Added: ${FIXTURE_RULE_SUGGESTION.candidate.split('\n')[1]}`);
  expect(document.body.textContent).toContain('Message 3 of 19');
  expect(document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuetext')).toBe('2 of 19');
  const rule = document.querySelector('[aria-label="Changes to your rule"]');

  await serverMovesTo({ scope: 'global', ...fixtureRuleTesting(6) });
  expect(document.body.textContent).toContain('Message 7 of 19, about 2 minutes left');

  await serverMovesTo(READY);
  expect(document.querySelector('[aria-label="Changes to your rule"]')).toBe(rule);
  expect(document.body.textContent).toContain('This rule6 right');
  expect(document.body.textContent).toContain('Would change2');
});

test('nothing to learn from is said as a first step, not as an error, and a retry asks again', async () => {
  await show({ scope: 'global', status: 'failed', error: 'There is no feedback.', noFeedback: true });
  expect(document.body.textContent).toContain('No rated messages yet');
  expect(alertText()).toBeUndefined();

  await press('Retry');
  expect(requests).toContain('POST');
});

test('the progress waits until the server knows what it will test on', async () => {
  await show({ scope: 'global', ...FIXTURE_RULE_WRITING, rated: 0, others: 0 });
  expect(document.body.textContent).not.toContain('Writing a rule');
  expect(button('Suggest')).toBeDefined();
});

test('retrying a failed load only loads again, since where the messages go is not known yet', async () => {
  failing = 'GET';
  await show(null);
  failing = null;
  await press('Retry');
  expect(requests).toEqual(['GET', 'GET']);
  expect(button('Suggest').disabled).toBe(false);
});

test('a suggestion for someone else blocks this one while it runs, and is not discarded unannounced once ready', async () => {
  await show({ ...RUNNING, scope: 'alice' });
  expect(button('Suggest').disabled).toBe(true);
  expect(document.body.textContent).toContain('A suggestion for Alice is still running');

  await serverMovesTo({ ...READY, scope: 'alice' });
  expect(button('Suggest').disabled).toBe(false);
  expect(document.body.textContent).toContain('Starting one here discards it');
});

test('the changes shown are against the rule saved now, so newer lines show as removed', async () => {
  await show(READY, null, `${SAVED}\nFlag threats.`);
  expect(document.body.textContent).toContain('Removed: Flag threats.');
  expect(document.body.textContent).toContain('Your rule has changed since this was written');
  expect(document.body.textContent).toContain('Earlier rule');
});

test('what a suggestion uses of an API quota is said before it starts, and only then', async () => {
  estimate = { requests: 27, tokens: 53_822 };
  await show(null);
  expect(document.body.textContent).toContain('about 54,000 tokens, as much as checking 27 new messages');

  await press('Suggest');
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('54,000'));
});

test('the keyboard focus stays in the section when the focused button goes away', async () => {
  await show(null);
  await press('Suggest');
  expect(document.activeElement).toBe(button('Cancel'));

  await serverMovesTo(READY);
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Suggested rule');
  expect(document.querySelector('[role="status"]')?.textContent).toBe('The suggested rule is ready');
});
