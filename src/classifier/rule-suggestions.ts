import { createLogger } from '../cli/logger.ts';
import { emitControlEvent } from '../store/events.ts';
import { suggestRule } from './rule-suggestion.ts';
import { estimateSuggestionCost } from './rule-suggestion-cost.ts';
import type { SuggestionCost } from './rule-suggestion-cost.ts';
import type { RuleSuggestion, SuggestionProgress } from './rule-suggestion.ts';

export type RuleSuggestionState = { scope: string } & (
  | ({ status: 'running' } & SuggestionProgress)
  | { status: 'failed'; error: string; noFeedback: boolean }
  | ({ status: 'ready' } & RuleSuggestion)
);

export type RuleSuggestions = ReturnType<typeof createRuleSuggestions>;

const logger = createLogger('rule-suggestions');

/**
 * Holds the one rule suggestion in progress or waiting for the operator. It
 * runs apart from any request, because on a CPU it outlasts what a browser or
 * a proxy waits for, and a phone drops the connection when its screen locks.
 * Kept in memory only: a restart loses it and changes nothing else.
 */
export function createRuleSuggestions({ suggest = suggestRule, userNames }: { suggest?: typeof suggestRule; userNames?: () => string[] } = {}) {
  let state: RuleSuggestionState | null = null;
  let run: AbortController | null = null;

  function update(next: RuleSuggestionState | null): void {
    state = next;
    emitControlEvent('rule-suggestion');
  }

  async function execute(scope: string, thisRun: AbortController): Promise<void> {
    const { signal } = thisRun;
    const outcome = await suggest(scope, {
      signal,
      userNames: userNames?.(),
      onProgress: (progress) => {
        if (!signal.aborted) update({ scope, status: 'running', ...progress });
      },
    }).catch((err: unknown) => ({ ok: false as const, error: err instanceof Error ? err.message : String(err), noFeedback: false }));
    if (signal.aborted) return;
    run = null;
    if (outcome.ok) {
      logger.info({ scope, summary: outcome.suggestion.backtest.summary }, 'rule suggestion ready');
      update({ scope, status: 'ready', ...outcome.suggestion });
    } else {
      logger.warn({ scope, error: outcome.error }, 'rule suggestion failed');
      update({ scope, status: 'failed', error: outcome.error, noFeedback: outcome.noFeedback ?? false });
    }
  }

  return {
    current: (): RuleSuggestionState | null => state,

    /** What starting one would roughly use. Null while one is running, when nothing can be started. */
    estimate: (scope: string): SuggestionCost | null => (run ? null : estimateSuggestionCost(scope)),

    /** Starts a suggestion, replacing a finished one. False while another is running. */
    start(scope: string): boolean {
      if (run) return false;
      run = new AbortController();
      update({ scope, status: 'running', rated: 0, others: 0, rule: null, test: null });
      void execute(scope, run);
      return true;
    },

    /** Cancels a running suggestion, or dismisses a finished one. */
    discard(): void {
      run?.abort();
      run = null;
      if (state) update(null);
    },
  };
}
