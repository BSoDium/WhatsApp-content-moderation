import { useEffect, useId, useRef, useState } from 'react';
import { RotateCcw, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { RuleSuggestion, RuleSuggestionStatus } from '@/lib/types';
import { useFollowIntoView } from '@/lib/useFollowIntoView';
import { useRuleSuggestion, type SuggestionError } from '@/lib/useRuleSuggestion';
import { cn } from '@/lib/utils';
import { CrossFade } from './CrossFade';
import { FieldNote } from './FieldNote';
import { GlideHeight } from './GlideHeight';
import { PillButton } from './PillButton';
import { PillLabel } from './PillLabel';
import { SuggestedRule } from './SuggestedRule';
import { SuggestionNotice } from './SuggestionNotice';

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

interface UsedRule {
  rule: string;
  // The unsaved text it took the place of in the editor.
  replaced: string | null;
}

const ABOUT = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });
const SUGGEST = { icon: Sparkles, label: 'Suggest' };
const CANCEL = { icon: X, label: 'Cancel' };
const RETRY = { icon: RotateCcw, label: 'Retry' };
const DISMISS_AWAY = { opacity: 0, scale: 0.8, x: 16 };
const DISMISS_SPRING = { type: 'spring', duration: 0.4, bounce: 0.25 } as const;
// Keeps the touch areas of two neighbours from overlapping.
const SIDE_BY_SIDE = 'after:-inset-x-[3px]';
const RULE_IN_EDITOR = 'The suggestion is in the editor. It applies once you save.';
const UNRATED_TITLE = 'No rated messages yet';
const EDITS_RESTORED = 'Your own edits are back in the editor.';

function phaseAnnouncement(suggestion: RuleSuggestion | null): string {
  if (suggestion?.status === 'running') return suggestion.rule ? 'Testing the rule' : 'Writing a rule';
  if (suggestion?.status === 'failed' && suggestion.noFeedback) return UNRATED_TITLE;
  return suggestion?.status === 'ready' ? 'The suggested rule is ready' : '';
}

function usageWarning({ requests, tokens }: NonNullable<RuleSuggestionStatus['estimate']>): string {
  return `This uses a lot of your API quota: about ${ABOUT.format(tokens)} tokens, as much as checking ${requests} new messages.`;
}

/** What to show in place of the description, if anything. */
function noticeFor(error: SuggestionError | null, suggestion: RuleSuggestion | null, isGlobal: boolean) {
  if (error) return { tone: 'fault', ...error } as const;
  if (suggestion?.status !== 'failed') return null;
  if (!suggestion.noFeedback) return { tone: 'fault', title: 'No rule was written', detail: suggestion.error } as const;
  return { tone: 'unrated', title: UNRATED_TITLE, detail: `Rate a few ${isGlobal ? '' : 'from this contact '}in the activity list, then try again.` } as const;
}

function titleOf(suggestion: RuleSuggestion | null): string {
  if (suggestion?.status === 'running') return suggestion.rule ? 'Testing this rule' : 'Writing a rule';
  return suggestion?.status === 'ready' ? 'Suggested rule' : 'Suggest a rule';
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
  const current = status?.suggestion?.scope === scope ? status.suggestion : null;
  // Until the server has counted the messages there is nothing to show, and it may turn out that there are none.
  const suggestion = current?.status === 'running' && current.rated === 0 ? null : current;
  const elsewhere = current ? null : (status?.suggestion ?? null);
  const elsewhereName = elsewhere && (elsewhere.scope === GLOBAL_SCOPE ? 'the policy' : (contactName?.(elsewhere.scope) ?? 'another contact'));
  const phase = suggestion?.status;
  const active = suggestion?.status === 'running' || suggestion?.status === 'ready' ? suggestion : null;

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

  function handleDismiss() {
    rootRef.current?.focus({ preventScroll: true });
    void discard();
  }

  const { follow, showWhole } = useFollowIntoView(rootRef);

  const elsewhereId = useId();
  const isGlobal = scope === GLOBAL_SCOPE;
  const title = titleOf(suggestion);
  const error = loadError ?? actionError;
  const notice = noticeFor(error, suggestion, isGlobal);
  const canRetry = loadError !== null || phase === 'failed';
  const [retries, setRetries] = useState(0);

  return (
    <section
      ref={rootRef}
      tabIndex={-1}
      aria-label={phase === 'ready' ? 'Suggested rule' : 'Suggest a rule'}
      onFocus={() => (hasFocus.current = true)}
      onBlur={() => (hasFocus.current = false)}
      className="flex scroll-mt-20 scroll-mb-[calc(6rem+var(--safe-bottom))] flex-col gap-3 outline-none lg:scroll-mb-8"
    >
      <span role="status" className="sr-only">
        {phaseAnnouncement(suggestion) || swap?.note}
      </span>

      <div>
        <div className="relative flex min-h-7 items-center justify-between gap-4">
          <CrossFade phase={title} className="leading-6 font-medium">
            {title}
          </CrossFade>
          {phase !== 'ready' && (
            <div className="flex shrink-0 gap-1.5">
              <AnimatePresence initial={false}>
                {phase === 'failed' && (
                  <motion.div key="dismiss" initial={DISMISS_AWAY} animate={{ opacity: 1, scale: 1, x: 0 }} exit={DISMISS_AWAY} transition={DISMISS_SPRING}>
                    <PillButton className={SIDE_BY_SIDE} onClick={handleDismiss}>
                      <PillLabel icon={X} label="Dismiss" />
                    </PillButton>
                  </motion.div>
                )}
              </AnimatePresence>
              <PillButton
                className={cn(phase === 'failed' && SIDE_BY_SIDE)}
                disabled={!loadError && phase !== 'running' && (disabled || !status || elsewhere?.status === 'running')}
                aria-describedby={elsewhere ? elsewhereId : undefined}
                onClick={(event) => {
                  // The button changes under the pointer, so the second half of a double click would undo the first.
                  if (event.detail > 1) return;
                  if (canRetry) setRetries((count) => count + 1);
                  if (loadError) void refresh();
                  else if (phase === 'running') void cancel();
                  else {
                    follow();
                    void start();
                  }
                }}
              >
                <PillLabel {...(phase === 'running' ? CANCEL : canRetry ? { ...RETRY, turns: retries } : SUGGEST)} />
              </PillButton>
            </div>
          )}
        </div>

        <GlideHeight phase={active ? 'active' : 'idle'} onSettled={showWhole} className="relative">
          <CrossFade phase={active ? 'active' : 'idle'}>
            {active ? (
              <SuggestedRule
                suggestion={active}
                savedRule={savedRule}
                draft={draft}
                disabled={disabled}
                failureNote={error && <FieldNote tone="error">{`${error.title}. ${error.detail}`}</FieldNote>}
                onUse={handleUse}
                onDiscard={discard}
                onSettled={showWhole}
              />
            ) : (
              <div className="max-w-prose pt-0.5 text-sm text-pretty text-muted-foreground">
                {/* The notice takes the place of the description: below it, a phone's tab bar would cover the answer to the press. */}
                <GlideHeight phase={notice?.title ?? 'description'} onSettled={showWhole} className="relative">
                  <CrossFade phase={notice?.title ?? 'description'}>
                    {notice ? (
                      <SuggestionNotice {...notice} />
                    ) : (
                      <p>
                        Learns from the verdicts you rated{isGlobal ? '' : ' for this contact'} and is tested on them before you decide. Nothing changes until you save.
                      </p>
                    )}
                  </CrossFade>
                </GlideHeight>
                {status?.apiHost && (
                  <p className="mt-1 wrap-break-word">Sends your rules, the messages you rated with your notes, some other recent ones and the conversation around each to {status.apiHost}.</p>
                )}
                {status?.estimate && (
                  <div className="mt-2">
                    <FieldNote tone="caution">{usageWarning(status.estimate)}</FieldNote>
                  </div>
                )}
              </div>
            )}
          </CrossFade>
        </GlideHeight>
      </div>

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
