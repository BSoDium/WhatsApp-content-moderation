import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FIXTURE_AUDIT_LOG, FIXTURE_FEEDBACK_UNDONE } from '@/lib/fixtures';
import { saveFeedback } from '@/lib/saveFeedback';
import type { AuditLogEntry, Feedback } from '@/lib/types';
import { FeedbackButtons, type FeedbackActions } from './FeedbackButtons';

const PASSED: AuditLogEntry = { ...FIXTURE_AUDIT_LOG[0], action: 'none', flagged: false };
const REMOVED: AuditLogEntry = { ...FIXTURE_AUDIT_LOG[0], action: 'delete+warn' };
const STILL_PENDING: Feedback = { ...FIXTURE_FEEDBACK_UNDONE, undo: { strikeReverted: true, messageRestored: 'pending', warningWithdrawn: 'pending', contactUnblocked: null, keepingStrike: 0 } };

let root: Root;
let liveUpdate: (feedback: Feedback | null) => void;

function Row({ initial, onGiveFeedback }: { initial: AuditLogEntry; onGiveFeedback: FeedbackActions['onGiveFeedback'] }) {
  const [entry, setEntry] = useState(initial);
  liveUpdate = (feedback) => setEntry((current) => ({ ...current, feedback }));
  return <FeedbackButtons entry={entry} onGiveFeedback={onGiveFeedback} onRemoveFeedback={async () => {}} />;
}

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find((each) => (each.getAttribute('aria-label') ?? each.textContent) === name);
  if (!found) throw new Error(`no "${name}" button`);
  return found;
}

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const press = (name: string) =>
  act(async () => {
    button(name).focus();
    button(name).click();
  });

/** A request that is answered by hand. */
function heldRequest() {
  let resolve = () => {};
  let reject = (_reason: Error) => {};
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  const send = vi.fn(() => promise);
  return { send, answer: () => act(async () => resolve()), fail: () => act(async () => reject(new Error('Request failed (500)'))) };
}

async function show(initial: AuditLogEntry, onGiveFeedback: FeedbackActions['onGiveFeedback']): Promise<void> {
  await act(async () => root.render(<Row initial={initial} onGiveFeedback={onGiveFeedback} />));
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  saveFeedback.dismissFailures();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('two quick taps on the thumbs-up send it once, and it keeps the focus', async () => {
  const { send, answer } = heldRequest();
  await show(PASSED, send);

  await press('Good call');
  await press('Good call');

  expect(send).toHaveBeenCalledTimes(1);
  expect(button('Good call').disabled).toBe(false);
  expect(document.activeElement).toBe(button('Good call'));
  await answer();
});

test('a restore shows its progress, and only offers to try again once the server has answered', async () => {
  const { send, answer } = heldRequest();
  await show(REMOVED, send);
  await press('Wrong call');
  await press('Restore message');

  await act(async () => liveUpdate(STILL_PENDING));
  expect(dialog()?.textContent).toContain('Restoring message');
  expect(dialog()?.textContent).not.toContain('Try again');
  expect(dialog()?.textContent).not.toContain('WhatsApp reconnects');
  expect(document.activeElement).toBe(dialog());

  await answer();
  expect(dialog()?.textContent).toContain('WhatsApp reconnects');
  expect(button('Try again')).toBeDefined();
});

test('a live update does not turn the form into another one while it is being sent', async () => {
  const { send, answer } = heldRequest();
  await show(PASSED, send);
  await press('Wrong call');
  await press('Should have been removed');

  await act(async () => liveUpdate({ kind: 'false_negative', note: null, createdAt: 0, undo: null }));
  expect(button('Should have been removed')).toBeDefined();
  expect(dialog()?.textContent).not.toContain('Remove feedback');

  await answer();
  expect(dialog()).toBeNull();
});

test('a failure stays in the open popover, with the note', async () => {
  const { send, fail } = heldRequest();
  await show(PASSED, send);
  await press('Wrong call');
  await press('Should have been removed');
  await fail();

  expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain('Request failed (500)');
  expect(button('Should have been removed').getAttribute('aria-disabled')).toBe('false');
  expect(saveFeedback.getState().failures).toEqual([]);
});

test('a failure after the popover was closed is reported by the save pill, which can send it again', async () => {
  const { send, fail } = heldRequest();
  await show(PASSED, send);
  await press('Wrong call');
  await press('Should have been removed');
  await press('Wrong call');
  expect(dialog()).toBeNull();
  await fail();

  const [failure] = saveFeedback.getState().failures;
  expect(failure).toMatchObject({ message: "Your feedback wasn't saved", reason: 'Request failed (500)' });
  send.mockResolvedValueOnce(undefined);
  await act(() => failure.retry());
  expect(send).toHaveBeenCalledTimes(2);
  expect(saveFeedback.getState().failures).toEqual([]);
});
