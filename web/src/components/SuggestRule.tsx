import { Loader2 } from 'lucide-react';
import type { RuleSuggestion } from '@/lib/types';
import { useRuleSuggestion } from '@/lib/useRuleSuggestion';
import { FieldNote } from './FieldNote';
import { PillButton } from './PillButton';
import { RuleBacktestSummary } from './RuleBacktestSummary';
import { RuleDiff } from './RuleDiff';

interface SuggestRuleProps {
  // 'global' for the policy, or a contact id for that contact's moderation context.
  scope: string;
  savedRule: string;
  // Puts the suggestion in the editor as an unsaved edit; saving stays the operator's own step.
  onUse: (rule: string) => void;
  disabled?: boolean;
  hasUnsavedEdits?: boolean;
}

/** Has the model write a rule from the verdicts the operator rated, and shows how it does on real messages before it is used. */
export function SuggestRule({ scope, savedRule, onUse, disabled, hasUnsavedEdits }: SuggestRuleProps) {
  const { status, error, start, discard } = useRuleSuggestion();
  const suggestion = status?.suggestion?.scope === scope ? status.suggestion : null;
  const busyElsewhere = status?.suggestion?.status === 'running' && !suggestion;

  if (suggestion?.status === 'ready') {
    return (
      <section aria-label="Suggested rule" className="flex flex-col gap-3 rounded-2xl bg-group p-4">
        <div>
          <p className="font-medium">Suggested rule</p>
          {suggestion.rationale && <p className="mt-0.5 text-sm text-muted-foreground">{suggestion.rationale}</p>}
        </div>
        <RuleDiff saved={suggestion.currentRule} suggested={suggestion.candidate} />
        <RuleBacktestSummary backtest={suggestion.backtest} />
        {!disabled && suggestion.currentRule.trim() !== savedRule.trim() && <FieldNote tone="caution">The saved rule has changed since this was written.</FieldNote>}
        {hasUnsavedEdits && <FieldNote tone="caution">Using it replaces your unsaved edits.</FieldNote>}
        <div className="flex justify-end gap-3">
          <PillButton onClick={discard}>Discard</PillButton>
          <PillButton
            disabled={disabled}
            onClick={() => {
              onUse(suggestion.candidate);
              void discard();
            }}
          >
            Use as draft
          </PillButton>
        </div>
      </section>
    );
  }

  const running = suggestion?.status === 'running';
  const failure = error ?? (suggestion?.status === 'failed' ? suggestion.error : null);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium leading-6">Suggest a rule from your feedback</p>
          <div className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
            {running ? <Progress suggestion={suggestion} /> : 'Learns from the verdicts you rated and is tested on them before you decide. Nothing changes until you save.'}
          </div>
          {!running && status?.apiHost && <p className="mt-1 text-sm text-muted-foreground">Sends those messages, your notes and the conversation around them to {status.apiHost}.</p>}
        </div>
        {running ? (
          <PillButton onClick={discard}>Cancel</PillButton>
        ) : (
          <PillButton disabled={disabled || (!status && !error) || busyElsewhere} onClick={() => start(scope)}>
            {failure ? 'Retry' : 'Suggest'}
          </PillButton>
        )}
      </div>
      {busyElsewhere && <p className="text-sm text-muted-foreground">Another suggestion is still running.</p>}
      {failure && !running && <FieldNote tone="error">{failure}</FieldNote>}
    </div>
  );
}

function Progress({ suggestion: { checked, total } }: { suggestion: Extract<RuleSuggestion, { status: 'running' }> }) {
  return (
    <>
      <span className="flex items-center gap-1.5 text-foreground tabular-nums">
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
        {total === 0 ? 'Writing a rule…' : `Testing it on message ${Math.min(checked + 1, total)} of ${total}…`}
      </span>
      <span className="mt-0.5 block">This can take several minutes, and pauses while new messages are judged. You can leave this page.</span>
    </>
  );
}
