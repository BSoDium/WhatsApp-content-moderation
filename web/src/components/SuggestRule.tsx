import { useEffect, useId, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { RuleSuggestion, RuleSuggestionStatus } from '@/lib/types';
import { useRuleSuggestion } from '@/lib/useRuleSuggestion';
import { FieldNote } from './FieldNote';
import { PillButton } from './PillButton';
import { RuleBacktestSummary } from './RuleBacktestSummary';
import { RuleDiff } from './RuleDiff';

const GLOBAL_SCOPE = 'global';

interface SuggestRuleProps {
  // 'global' for the policy, or a contact id for that contact's moderation context.
  scope: string;
  // Null until it has loaded.
  savedRule: string | null;
  // The editor's unsaved text, or null when it shows the saved rule.
  draft: string | null;
  // Puts a text in the editor as an unsaved edit; saving stays the operator's own step.
  onDraft: (rule: string) => void;
  disabled?: boolean;
  // Names the contact a suggestion elsewhere belongs to.
  contactName?: (contactId: string) => string | undefined;
}

type Running = Extract<RuleSuggestion, { status: 'running' }>;

interface UsedRule {
  rule: string;
  // The unsaved text it took the place of in the editor.
  replaced: string | null;
}

const ABOUT = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });
const RULE_IN_EDITOR = 'The suggestion is in the editor. It applies once you save.';
const EDITS_RESTORED = 'Your own edits are back in the editor.';

function phaseAnnouncement(suggestion: RuleSuggestion | null): string {
  if (suggestion?.status === 'running') return suggestion.total === 0 ? 'Writing a rule' : 'Testing the rule';
  return suggestion?.status === 'ready' ? 'The suggested rule is ready' : '';
}

function usageWarning({ requests, tokens }: NonNullable<RuleSuggestionStatus['estimate']>): string {
  return `This uses a lot of your API quota: about ${ABOUT.format(tokens)} tokens, as much as checking ${requests} new messages.`;
}

/** The note under a used suggestion, and the text to swap it for. Null once either text is edited further, since a swap would then lose what was typed. */
function draftSwap({ rule, replaced }: UsedRule, draft: string | null): { note: string; label: string; text: string | null } | null {
  if (draft === null) return null;
  if (draft === rule) return { note: RULE_IN_EDITOR, label: 'Restore my edits', text: replaced };
  if (draft === replaced) return { note: EDITS_RESTORED, label: 'Use suggestion', text: rule };
  return null;
}

/** Has the model write a rule from the verdicts the operator rated, and shows how it does on real messages before it is used. */
export function SuggestRule({ scope, savedRule, draft, onDraft, disabled, contactName }: SuggestRuleProps) {
  const { status, loadError, actionError, refresh, start, cancel, discard } = useRuleSuggestion(scope);
  const suggestion = status?.suggestion?.scope === scope ? status.suggestion : null;
  const elsewhere = suggestion ? null : (status?.suggestion ?? null);
  const elsewhereName = elsewhere && (elsewhere.scope === GLOBAL_SCOPE ? 'the policy' : (contactName?.(elsewhere.scope) ?? 'another contact'));
  const phase = suggestion?.status;

  // The focused button can go away with its state, which would drop a keyboard user back at the top of the page.
  const rootRef = useRef<HTMLElement>(null);
  const hasFocus = useRef(false);
  useEffect(() => {
    if (hasFocus.current && !rootRef.current?.contains(document.activeElement)) rootRef.current?.focus({ preventScroll: true });
  }, [phase, draft]);

  const [used, setUsed] = useState<UsedRule | null>(null);

  const swap = used && draftSwap(used, draft);

  function handleUse(rule: string) {
    // Chrome drops the focus from a button as it gets disabled, before the effect above could catch it.
    rootRef.current?.focus({ preventScroll: true });
    setUsed({ rule, replaced: draft });
    onDraft(rule);
    void discard();
  }

  const elsewhereId = useId();
  const failure = loadError ?? actionError ?? (suggestion?.status === 'failed' ? suggestion.error : null);

  const failureNote = failure && <FieldNote tone="error">{failure}</FieldNote>;

  return (
    <section
      ref={rootRef}
      tabIndex={-1}
      aria-label={phase === 'ready' ? 'Suggested rule' : 'Suggest a rule'}
      onFocus={() => (hasFocus.current = true)}
      onBlur={() => (hasFocus.current = false)}
      className="flex flex-col gap-3 outline-none"
    >
      <span role="status" className="sr-only">
        {phaseAnnouncement(suggestion) || swap?.note}
      </span>

      {suggestion?.status === 'ready' ? (
        <>
          <Ready suggestion={suggestion} savedRule={savedRule} draft={draft} disabled={disabled} onUse={() => handleUse(suggestion.candidate)} onDiscard={discard} />
          {failureNote}
        </>
      ) : (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 text-sm text-pretty text-muted-foreground">
            <p className="text-base leading-6 font-medium text-foreground">Suggest a rule</p>
            {suggestion?.status === 'running' ? (
              <>
                <Progress suggestion={suggestion} />
                {failureNote && <div className="mt-1">{failureNote}</div>}
              </>
            ) : (
              <>
                {/* In place of the description: below it, a phone's tab bar would cover the answer to the press. */}
                {failureNote ? (
                  <div className="mt-0.5">{failureNote}</div>
                ) : (
                  <p className="mt-0.5">
                    Learns from the verdicts you rated{scope === GLOBAL_SCOPE ? '' : ' for this contact'} and is tested on them before you decide. Nothing changes until you save.
                  </p>
                )}
                {status?.apiHost && (
                  <p className="mt-1 wrap-break-word">Sends your rules, the messages you rated with your notes, some other recent ones and the conversation around each to {status.apiHost}.</p>
                )}
                {status?.estimate && (
                  <div className="mt-2">
                    <FieldNote tone="caution">{usageWarning(status.estimate)}</FieldNote>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-4">
            <PillButton
              disabled={!loadError && phase !== 'running' && (disabled || !status || elsewhere?.status === 'running')}
              aria-describedby={elsewhere ? elsewhereId : undefined}
              onClick={(event) => {
                // The button changes under the pointer, so the second half of a double click would undo the first.
                if (event.detail > 1) return;
                if (loadError) void refresh();
                else if (phase === 'running') void cancel();
                else void start();
              }}
            >
              {phase === 'running' ? 'Cancel' : loadError || phase === 'failed' ? 'Retry' : 'Suggest'}
            </PillButton>
            {phase === 'failed' && <PillButton onClick={discard}>Dismiss</PillButton>}
          </div>
        </div>
      )}

      {elsewhere && elsewhere.status !== 'failed' && (
        <p id={elsewhereId} className="text-sm wrap-break-word text-muted-foreground">
          {elsewhere.status === 'running'
            ? `A suggestion for ${elsewhereName} is still running. Only one can run at a time.`
            : `A suggestion for ${elsewhereName} is waiting for you. Starting one here discards it.`}
        </p>
      )}
      {swap && phase !== 'running' && (
        <div className="flex items-center justify-between gap-4">
          <p className="min-w-0 text-sm text-muted-foreground">{swap.note}</p>
          {swap.text !== null && (
            <PillButton disabled={disabled} onClick={() => onDraft(swap.text ?? '')}>
              {swap.label}
            </PillButton>
          )}
        </div>
      )}
    </section>
  );
}

interface ReadyProps extends Pick<SuggestRuleProps, 'savedRule' | 'draft' | 'disabled'> {
  suggestion: Extract<RuleSuggestion, { status: 'ready' }>;
  onUse: () => void;
  onDiscard: () => void;
}

function Ready({ suggestion: { currentRule, candidate, rationale, backtest }, savedRule, draft, disabled, onUse, onDiscard }: ReadyProps) {
  const ruleChanged = savedRule !== null && savedRule.trim() !== currentRule.trim();
  const inEditor = (draft ?? savedRule) === candidate;

  return (
    <>
      <div className="wrap-break-word">
        <p className="leading-6 font-medium">Suggested rule</p>
        {rationale && <p className="mt-0.5 text-sm text-muted-foreground">{rationale}</p>}
      </div>
      {ruleChanged && <FieldNote tone="caution">Your rule has changed since this was written. The lines below compare with the rule saved now, the scores with the earlier one.</FieldNote>}
      <RuleDiff saved={savedRule ?? currentRule} suggested={candidate} />
      <RuleBacktestSummary backtest={backtest} comparedWith={ruleChanged ? 'Earlier rule' : 'Saved rule'} />
      {draft !== null && !inEditor && <FieldNote tone="caution">Using it replaces your unsaved edits. You can bring them back right after.</FieldNote>}
      <div className="flex justify-end gap-4">
        <PillButton onClick={onDiscard}>Discard</PillButton>
        <PillButton disabled={disabled || savedRule === null || inEditor} onClick={onUse}>
          Use as draft
        </PillButton>
      </div>
    </>
  );
}

function Progress({ suggestion: { checked, total } }: { suggestion: Running }) {
  return (
    <>
      <p className="mt-0.5 flex items-center gap-1.5 text-foreground tabular-nums">
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
        {total === 0 ? 'Writing a rule…' : `Testing it on message ${Math.min(checked + 1, total)} of ${total}…`}
      </p>
      <p className="mt-0.5">This can take several minutes, and pauses while new messages are judged. You can leave this page.</p>
    </>
  );
}
