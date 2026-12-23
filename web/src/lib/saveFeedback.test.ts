import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaveFeedback, SAVED_CONFIRMATION_MS } from './saveFeedback';

const LONGER_THAN_SLOW_MS = 1000;

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createSaveFeedback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('confirms a fast save without a saving phase, then goes idle', async () => {
    const feedback = createSaveFeedback();
    const phases: string[] = [];
    feedback.subscribe(() => phases.push(feedback.getState().phase));
    const result = await feedback.trackSave({ key: 'a', failureMessage: 'x', run: async () => 7 });
    expect(result).toEqual({ ok: true, value: 7 });
    expect(feedback.getState().phase).toBe('saved');
    expect(phases).not.toContain('saving');
    vi.advanceTimersByTime(SAVED_CONFIRMATION_MS);
    expect(feedback.getState().phase).toBe('idle');
  });

  it('says saving when slow, and saved only once every save has settled', async () => {
    const feedback = createSaveFeedback();
    const first = deferred();
    const second = deferred();
    const a = feedback.trackSave({ key: 'a', failureMessage: 'x', run: () => first.promise });
    const b = feedback.trackSave({ key: 'b', failureMessage: 'x', run: () => second.promise });
    vi.advanceTimersByTime(LONGER_THAN_SLOW_MS);
    expect(feedback.getState().phase).toBe('saving');
    first.resolve();
    await a;
    expect(feedback.getState().phase).toBe('saving');
    second.resolve();
    await b;
    expect(feedback.getState().phase).toBe('saved');
  });

  it('restarts the confirmation when another save succeeds', async () => {
    const feedback = createSaveFeedback();
    const save = () => feedback.trackSave({ key: 'a', failureMessage: 'x', run: async () => {} });
    await save();
    vi.advanceTimersByTime(SAVED_CONFIRMATION_MS - 1);
    await save();
    vi.advanceTimersByTime(SAVED_CONFIRMATION_MS - 1);
    expect(feedback.getState().phase).toBe('saved');
  });

  it('keeps a failure until its retry succeeds', async () => {
    const feedback = createSaveFeedback();
    const run = vi.fn().mockRejectedValueOnce(new Error('locked')).mockResolvedValueOnce(undefined);
    const result = await feedback.trackSave({ key: 'a', failureMessage: "Couldn't save A", run });
    expect(result).toEqual({ ok: false, reason: 'locked' });
    await feedback.trackSave({ key: 'b', failureMessage: 'x', run: async () => {} });
    vi.advanceTimersByTime(SAVED_CONFIRMATION_MS * 10);
    expect(feedback.getState().failures).toMatchObject([{ key: 'a', message: "Couldn't save A", reason: 'locked' }]);
    await feedback.getState().failures[0].retry();
    expect(run).toHaveBeenCalledTimes(2);
    expect(feedback.getState().failures).toEqual([]);
    expect(feedback.getState().phase).toBe('saved');
  });

  it('ignores the failure of a save that a newer one replaced', async () => {
    const feedback = createSaveFeedback();
    const old = deferred();
    const first = feedback.trackSave({ key: 'a', failureMessage: 'x', run: () => old.promise });
    await feedback.trackSave({ key: 'a', failureMessage: 'x', run: async () => {} });
    old.reject(new Error('late'));
    await first;
    expect(feedback.getState().failures).toEqual([]);
  });

  it('ignores the retry of a failure that a newer save replaced', async () => {
    const feedback = createSaveFeedback();
    const old = vi.fn().mockRejectedValue(new Error('locked'));
    await feedback.trackSave({ key: 'a', failureMessage: 'x', run: old });
    const [failure] = feedback.getState().failures;
    await feedback.trackSave({ key: 'a', failureMessage: 'x', run: async () => {} });
    await failure.retry();
    expect(old).toHaveBeenCalledTimes(1);
  });

  it('sends one request for a double press on retry', async () => {
    const feedback = createSaveFeedback();
    const run = vi.fn().mockRejectedValueOnce(new Error('locked')).mockResolvedValue(undefined);
    await feedback.trackSave({ key: 'a', failureMessage: 'x', run });
    const [failure] = feedback.getState().failures;
    await Promise.all([failure.retry(), failure.retry()]);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('leaves out the confirmation when asked to', async () => {
    const feedback = createSaveFeedback();
    await feedback.trackSave({ key: 'a', failureMessage: 'x', confirm: false, run: async () => {} });
    expect(feedback.getState().phase).toBe('idle');
  });
});
