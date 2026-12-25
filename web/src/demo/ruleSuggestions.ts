import type { AuditLogEntry, RuleSuggestion, RuleSuggestionStatus } from '@/lib/types';
import type { DemoBackend } from './backend';

const GLOBAL_SCOPE = 'global';
const WRITING_MS = 1600;
const CHECK_MS = 180;
const OTHER_MESSAGES_CHECKED = 12;
const TOKENS_PER_REQUEST = 2000;
const FALLBACK_LINE = 'Leave alone venting about work, the weather or a broken machine, however harsh the words.';
const PRESSURE_LINE = 'Flag a message when the contact pressures me to answer, call back or send money right away ("answer me", "réponds", "send it now").';

function isMistake({ feedback }: AuditLogEntry): boolean {
  return feedback?.kind === 'false_positive' || feedback?.kind === 'false_negative';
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
    const total = rated.length + OTHER_MESSAGES_CHECKED;
    this.update({ scope, status: 'running', checked: 0, total: 0 });
    this.timer = setTimeout(() => this.test(scope, rated, 0, total), WRITING_MS);
    return true;
  }

  discard(): void {
    clearTimeout(this.timer);
    this.update(null);
  }

  private test(scope: string, rated: AuditLogEntry[], checked: number, total: number): void {
    if (checked < total) {
      this.update({ scope, status: 'running', checked, total });
      this.timer = setTimeout(() => this.test(scope, rated, checked + 1, total), CHECK_MS);
      return;
    }
    const currentRule = scope === GLOBAL_SCOPE ? this.backend.getPolicy() : (this.backend.contact(scope)?.context ?? '');
    const missed = rated.some(({ feedback }) => feedback?.kind === 'false_negative');
    this.update({
      scope,
      status: 'ready',
      currentRule,
      candidate: `${currentRule.trim()}\n- ${missed ? PRESSURE_LINE : FALLBACK_LINE}`.trim(),
      rationale: missed ? 'Adds the pressure to answer that the messages you rated have in common.' : 'Keeps harsh words about things and work from being taken as aimed at you.',
      backtest: {
        stillWrong: [],
        flips: [],
        summary: { labelled: rated.length, correctBefore: rated.filter((entry) => !isMistake(entry)).length, correctNow: rated.length, failed: 0, checkedUnlabelled: OTHER_MESSAGES_CHECKED },
      },
    });
  }

  private update(next: RuleSuggestion | null): void {
    this.state = next;
    this.backend.emit('rule-suggestion');
  }
}
