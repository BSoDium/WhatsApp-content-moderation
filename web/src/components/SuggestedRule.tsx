import { useState, type ReactNode } from 'react';
import { ArrowUp, X } from 'lucide-react';
import type { RuleSuggestion } from '@/lib/types';
import { countOf } from '@/lib/countOf';
import { FieldNote } from './FieldNote';
import { GlideHeight } from './GlideHeight';
import { PillButton } from './PillButton';
import { PillLabel } from './PillLabel';
import { RuleBacktestSummary } from './RuleBacktestSummary';
import { RuleBeingWritten } from './RuleBeingWritten';
import { RuleDiff } from './RuleDiff';
import { RuleOutcomes } from './RuleOutcomes';
import { RuleTestStatus } from './RuleTestStatus';

interface SuggestedRuleProps {
  suggestion: Extract<RuleSuggestion, { status: 'running' | 'ready' }>;
  savedRule: string | null;
  draft: string | null;
  disabled?: boolean;
  failureNote: ReactNode;
  onUse: (rule: string) => void;
  onDiscard: () => void;
  // Called when a new part of it has finished coming in.
  onSettled: () => void;
}

/**
 * A suggestion from its first word to its result, in one layout: the rule and
 * the marks appear where they will stay, so nothing moves away from someone
 * who is already reading.
 */
export function SuggestedRule({ suggestion, savedRule, draft, disabled, failureNote, onUse, onDiscard, onSettled }: SuggestedRuleProps) {
  const running = suggestion.status === 'running' ? suggestion : null;
  const ready = suggestion.status === 'ready' ? suggestion : null;
  const rule = running ? running.rule : ready;
  const backtest = ready?.backtest ?? running?.test?.backtest ?? null;
  const rated = running?.rated ?? ready?.backtest.ratedOutcomes.length ?? 0;
  const others = running?.others ?? ready?.backtest.otherOutcomes.length ?? 0;

  const ruleChanged = rule !== null && savedRule !== null && savedRule.trim() !== rule.currentRule.trim();
  const inEditor = ready !== null && (draft ?? savedRule) === ready.candidate;
  const written = rule ? 'written' : 'writing';
  // Only a rule that was seen being written settles out of its letters.
  const [seenWriting] = useState(rule === null);

  return (
    <div className="flex flex-col gap-3">
      <GlideHeight phase={written}>
        <p key={written} className="min-h-5.5 max-w-prose animate-in pt-0.5 text-sm wrap-break-word text-pretty text-muted-foreground duration-300 fade-in">
          {rule ? rule.rationale : rated > 0 && `From the ${countOf(rated, 'verdict')} you rated.`}
        </p>
      </GlideHeight>
      {running && failureNote}
      {ruleChanged && <FieldNote tone="caution">Your rule has changed since this was written. The lines below compare with the rule saved now, the scores with the earlier one.</FieldNote>}

      <GlideHeight phase={written} onSettled={onSettled}>
        {rule ? (
          <RuleDiff saved={savedRule ?? rule.currentRule} suggested={rule.candidate} resolving={seenWriting} />
        ) : (
          <RuleBeingWritten />
        )}
      </GlideHeight>

      <RuleOutcomes rated={rated} others={others} backtest={backtest} judging={typeof running?.test?.judging === 'string'} comparedWith={ruleChanged ? 'Earlier rule' : 'Saved rule'} />

      <GlideHeight phase={suggestion.status} onSettled={onSettled}>
        {running ? (
          <RuleTestStatus total={rated + others} test={running.test} />
        ) : (
          ready && (
            <div className="flex animate-in flex-col gap-3 duration-300 fade-in">
              <RuleBacktestSummary backtest={ready.backtest} />
              {draft !== null && !inEditor && <FieldNote tone="caution">Using it replaces your unsaved edits. You can bring them back right after.</FieldNote>}
              <div className="flex justify-end gap-1.5">
                <PillButton className="after:-inset-x-[3px]" onClick={onDiscard}>
                  <PillLabel icon={X} label="Discard" />
                </PillButton>
                <PillButton className="after:-inset-x-[3px]" disabled={disabled || savedRule === null || inEditor} onClick={() => onUse(ready.candidate)}>
                  <PillLabel icon={ArrowUp} label="Use as draft" />
                </PillButton>
              </div>
              {failureNote}
            </div>
          )
        )}
      </GlideHeight>
    </div>
  );
}
