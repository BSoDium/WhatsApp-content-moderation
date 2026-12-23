// A save that settles faster than this goes straight to "Saved", rather than flashing a spinner first.
const SLOW_SAVE_MS = 400;
export const SAVED_CONFIRMATION_MS = 2000;

export interface SaveFailure {
  key: string;
  message: string;
  reason: string;
  retry: () => Promise<void>;
}

export interface SaveFeedbackState {
  phase: 'idle' | 'saving' | 'saved';
  pending: number;
  failures: readonly SaveFailure[];
}

interface TrackedSave<T> {
  // Identifies what is being changed: a new save of it replaces its last failure.
  key: string;
  failureMessage: string;
  run: () => Promise<T>;
  // False when success is already reported elsewhere.
  confirm?: boolean;
}

export type SaveResult<T> = { ok: true; value: T } | { ok: false; reason: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createSaveFeedback() {
  let state: SaveFeedbackState = { phase: 'idle', pending: 0, failures: [] };
  let slowTimer: ReturnType<typeof setTimeout> | undefined;
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  const latestAttempt = new Map<string, symbol>();
  const listeners = new Set<() => void>();

  function update(patch: Partial<SaveFeedbackState>): void {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function dismissFailure(key: string): void {
    if (state.failures.some((failure) => failure.key === key)) update({ failures: state.failures.filter((failure) => failure.key !== key) });
  }

  function confirmSaved(): void {
    clearTimeout(savedTimer);
    update({ phase: 'saved' });
    savedTimer = setTimeout(() => {
      if (state.phase === 'saved') update({ phase: 'idle' });
    }, SAVED_CONFIRMATION_MS);
  }

  /** Runs a save and reports it in the app's one save pill. Never throws: a failure is returned, and stays in the pill until it is retried, superseded or dismissed. */
  async function trackSave<T>(save: TrackedSave<T>): Promise<SaveResult<T>> {
    const { key, failureMessage, run, confirm = true } = save;
    const attempt = Symbol(key);
    latestAttempt.set(key, attempt);
    dismissFailure(key);
    update({ pending: state.pending + 1 });
    if (state.pending === 1) slowTimer = setTimeout(() => update({ phase: 'saving' }), SLOW_SAVE_MS);

    let result: SaveResult<T>;
    try {
      result = { ok: true, value: await run() };
    } catch (error: unknown) {
      console.error(failureMessage, error);
      result = { ok: false, reason: errorMessage(error) };
    }

    const superseded = latestAttempt.get(key) !== attempt;
    if (!superseded) latestAttempt.delete(key);
    update({ pending: state.pending - 1 });
    const settled = state.pending === 0;
    if (settled) clearTimeout(slowTimer);

    if (!result.ok && !superseded) {
      const failure: SaveFailure = {
        key,
        message: failureMessage,
        reason: result.reason,
        // The press can blur a field, which saves a newer value first. The fading pill still gets the click, and must not send the old value over it.
        retry: async () => {
          if (state.failures.includes(failure)) await trackSave(save);
        },
      };
      update({ failures: [...state.failures, failure] });
    }
    if (settled) {
      if (result.ok && confirm) confirmSaved();
      else update({ phase: 'idle' });
    }
    return result;
  }

  return {
    trackSave,
    dismissFailures: () => update({ failures: [] }),
    getState: () => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const saveFeedback = createSaveFeedback();
export const { trackSave } = saveFeedback;
