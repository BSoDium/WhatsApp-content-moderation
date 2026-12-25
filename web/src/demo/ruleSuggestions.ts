import type { AuditLogEntry, RuleBacktest, RuleSuggestion, RuleSuggestionStatus, RuleTestProgress, WrittenRule } from '@/lib/types';
import type { DemoBackend } from './backend';

const GLOBAL_SCOPE = 'global';
const WRITING_MS = 4500;
const CHECK_MS = 900;
const OTHER_MESSAGES_CHECKED = 12;
const TOKENS_PER_REQUEST = 2000;
const MIN_MESSAGES_FOR_PACE = 3;
// From this many rated messages on, the first stays wrong: a rule that gets everything right would look staged.
const ENOUGH_TO_MISS_ONE = 5;
// What the demo's rule takes for pressure in a friendly message.
const SOUNDS_PRESSING = /envoie|réponds|appelle/i;
const FALLBACK_LINE = 'Leave alone venting about work, the weather or a broken machine, however harsh the words.';
const PRESSURE_LINE = 'Flag a message when the contact pressures me to answer, call back or send money right away ("answer me", "réponds", "send it now").';

function isMistake({ feedback }: AuditLogEntry): boolean {
  return feedback?.kind === 'false_positive' || feedback?.kind === 'false_negative';
}

function judged({ id, message }: AuditLogEntry, nowFlagged: boolean) {
  return { auditLogId: id, message, nowFlagged };
}

/** Mirrors src/classifier/rule-suggestions.ts. The demo has no model to ask: the rule is a fixed line and the scores come from the feedback given. */
export class DemoRuleSuggestions {
  private state: RuleSuggestion | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly backend: DemoBackend;

  constructor(backend: DemoBackend) {
    this.backend = backend;
  }

  status(scope: string | null = null): RuleSuggestionStatus {
    const baseUrl = this.backend.settingValue('LLM_BASE_URL');
    const usesApi = this.backend.settingValue('LLM_PROVIDER') === 'openai';
    return {
      apiHost: usesApi ? (URL.canParse(baseUrl) ? new URL(baseUrl).host : baseUrl) : null,
      estimate: usesApi && scope && this.state?.status !== 'running' ? this.estimate(scope) : null,
      suggestion: this.state,
    };
  }

  private estimate(scope: string): RuleSuggestionStatus['estimate'] {
    const rated = this.backend.ratedMessages(scope === GLOBAL_SCOPE ? undefined : scope);
    if (rated.length === 0) return null;
    const requests = 1 + rated.length + OTHER_MESSAGES_CHECKED + rated.filter(isMistake).length;
    return { requests, tokens: requests * TOKENS_PER_REQUEST };
  }

  start(scope: string): boolean {
    if (this.state?.status === 'running') return false;
    const rated = this.backend.ratedMessages(scope === GLOBAL_SCOPE ? undefined : scope);
    if (rated.length === 0) {
      this.update({ scope, status: 'failed', error: 'There is no feedback to learn from yet. Rate some verdicts in the activity list first.' });
      return true;
    }
    const others = this.backend.unratedMessages([...new Set(rated.map(({ contactId }) => contactId))], OTHER_MESSAGES_CHECKED);
    this.update({ scope, status: 'running', rated: rated.length, others: others.length, rule: null, test: null });
    this.timer = setTimeout(() => this.test(scope, this.write(scope, rated), rated, others, 0), WRITING_MS);
    return true;
  }

  discard(): void {
    clearTimeout(this.timer);
    this.update(null);
  }

  private write(scope: string, rated: AuditLogEntry[]): WrittenRule {
    const currentRule = scope === GLOBAL_SCOPE ? this.backend.getPolicy() : (this.backend.contact(scope)?.context ?? '');
    const missed = rated.some(({ feedback }) => feedback?.kind === 'false_negative');
    return {
      currentRule,
      candidate: `${currentRule.trim()}\n- ${missed ? PRESSURE_LINE : FALLBACK_LINE}`.trim(),
      rationale: missed ? 'Adds the pressure to answer that the messages you rated have in common.' : 'Keeps harsh words about things and work from being taken as aimed at you.',
    };
  }

  private test(scope: string, rule: WrittenRule, rated: AuditLogEntry[], others: AuditLogEntry[], checked: number): void {
    const queue = [...rated, ...others];
    const backtest = this.backtest(rated, others, checked);
    if (checked === queue.length) {
      this.update({ scope, status: 'ready', ...rule, backtest });
      return;
    }
    const test: RuleTestProgress = { backtest, judging: queue[checked].message, msPerMessage: checked < MIN_MESSAGES_FOR_PACE ? null : CHECK_MS };
    this.update({ scope, status: 'running', rated: rated.length, others: others.length, rule, test });
    this.timer = setTimeout(() => this.test(scope, rule, rated, others, checked + 1), CHECK_MS);
  }

  private backtest(rated: AuditLogEntry[], others: AuditLogEntry[], checked: number): RuleBacktest {
    const missesOne = rated.length >= ENOUGH_TO_MISS_ONE;
    const testedRated = rated.slice(0, checked);
    const testedOthers = others.slice(0, Math.max(0, checked - rated.length));
    const ratedOutcomes = testedRated.map((entry, index) => ({ before: !isMistake(entry), now: !(missesOne && index === 0) }));
    const otherOutcomes = testedOthers.map(({ flagged, message }) => !flagged && SOUNDS_PRESSING.test(message));
    return {
      ratedOutcomes,
      otherOutcomes,
      stillWrong: testedRated.filter((_, index) => !ratedOutcomes[index].now).map((entry) => judged(entry, entry.feedback?.kind === 'false_positive' || entry.feedback?.kind === 'confirmed_pass')),
      flips: testedOthers.filter((_, index) => otherOutcomes[index]).map((entry) => judged(entry, !entry.flagged)),
      summary: {
        labelled: rated.length,
        correctBefore: ratedOutcomes.filter(({ before }) => before).length,
        correctNow: ratedOutcomes.filter(({ now }) => now).length,
        failed: 0,
        checkedUnlabelled: testedOthers.length,
      },
    };
  }

  private update(next: RuleSuggestion | null): void {
    this.state = next;
    this.backend.emit('rule-suggestion');
  }
}
