import type { AuditLogEntry, AuditLogPage, BlockState, Contact, FeedbackKind, FeedbackUndo, OverrideCommand, RosterEntry, ServerStatus, Setting, Stats } from '@/lib/types';
import { feedbackKinds, isRemoved } from '@/lib/feedback';
import { DEMO_PEOPLE, SELF_ID, SELF_NAME, type DemoPerson } from './people';
import { DemoRuleSuggestions } from './ruleSuggestions';
import { demoModelSource } from './modelSource';
import { demoTrace } from './trace';
import { DEMO_POLICY_TEXT, DEMO_SETTINGS, validateSettingValue } from './settings';

const SECRET_MASK = '••••••••';

export type ControlTopic = 'contacts' | 'roster' | 'settings' | 'policy' | 'audit-log' | 'rule-suggestion';

export interface ContactState {
  person: DemoPerson;
  photoUrl: string | null;
  lastMessageAt: number | null;
  monitored: boolean;
  escalationEnabled: boolean;
  context: string | null;
  about: string | null;
  paused: boolean;
  strikeCount: number;
  lastStrikeAt: number | null;
  lastWarnAt: number | null;
  block: BlockState | null;
  // The message that set off the current block, and the strikes that starting it wiped. null = blocked by hand or by calls.
  blockCause: { entryId: number; strikeCount: number } | null;
  // `endsAt` is null while a block with no end date lasts.
  blockHistory: { startedAt: number; endsAt: number | null }[];
  callUnanswered: number;
  lastUnansweredAt: number | null;
  callStrikes: number;
  callThresholdOverride: number | null;
  blockBackoffMaxOverrideMs: number | null;
}

export type NewAuditEntry = Omit<AuditLogEntry, 'id' | 'contactName'>;

const DEFAULT_AUDIT_PAGE_LIMIT = 50;
const MAX_AUDIT_PAGE_LIMIT = 200;
const MAX_CONTEXT_LENGTH = 500;
const MAX_ABOUT_LENGTH = 2_000;
const MAX_POLICY_LENGTH = 8000;
const FLAGGED_DELETED_ACTIONS: ReadonlySet<string> = new Set(['delete+warn', 'delete']);
const CLASSIFIED_ACTIONS: ReadonlySet<string> = new Set(['delete+warn', 'delete', 'shadow', 'none', 'classifier_error']);
const CATEGORY_ACTIONS: ReadonlySet<string> = new Set(['delete+warn', 'delete', 'shadow']);

export function decayUnanswered(backend: DemoBackend, state: ContactState, at: number): void {
  const decayMs = backend.settingNumber('UNANSWERED_CALL_DECAY_MS');
  if (decayMs <= 0 || state.lastUnansweredAt === null || state.callUnanswered === 0) return;
  const forgiven = Math.floor((at - state.lastUnansweredAt) / decayMs);
  if (forgiven <= 0) return;
  state.callUnanswered = Math.max(0, state.callUnanswered - forgiven);
  state.lastUnansweredAt += forgiven * decayMs;
}

export type CommandResult = { ok: true; body: unknown } | { ok: false; status: number; error: string };

export class DemoBackend {
  readonly startedAt: number;
  private readonly contacts = new Map<string, ContactState>();
  // Numbers merged into another contact, by the one they are moderated as.
  private readonly links = new Map<string, string>();
  private readonly audit: AuditLogEntry[] = [];
  private readonly listeners = new Set<(topic: ControlTopic) => void>();
  private settings: Setting[] = DEMO_SETTINGS.map((definition) => ({ ...definition }));
  private policy = DEMO_POLICY_TEXT;
  private nextId = 1;
  readonly ruleSuggestions = new DemoRuleSuggestions(this);

  constructor(now: number, people: DemoPerson[] = DEMO_PEOPLE) {
    this.startedAt = now - (9 * 24 + 6) * 60 * 60 * 1000;
    people.forEach((person) => {
      this.contacts.set(person.id, {
        person,
        photoUrl: person.portraitUrl,
        lastMessageAt: null,
        monitored: person.monitored,
        escalationEnabled: true,
        context: person.context ?? null,
        about: person.about ?? null,
        paused: false,
        strikeCount: 0,
        lastStrikeAt: null,
        lastWarnAt: null,
        block: null,
        blockCause: null,
        blockHistory: [],
        callUnanswered: 0,
        lastUnansweredAt: null,
        callStrikes: 0,
        callThresholdOverride: null,
        blockBackoffMaxOverrideMs: null,
      });
    });
  }

  subscribe(listener: (topic: ControlTopic) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(topic: ControlTopic): void {
    for (const listener of this.listeners) listener(topic);
  }

  private personOf(number: string): string {
    return this.links.get(number) ?? number;
  }

  numbersOf(personId: string): string[] {
    return [personId, ...[...this.links].filter(([, linkedTo]) => linkedTo === personId).map(([number]) => number)];
  }

  contact(id: string): ContactState | undefined {
    return this.contacts.get(this.personOf(id));
  }

  allContacts(): ContactState[] {
    return [...this.contacts.values()].filter((state) => !this.links.has(state.person.id));
  }

  merge(contactId: string, otherContactId: string): CommandResult {
    const [person, other] = [this.contact(contactId), this.contact(otherContactId)];
    if (!person || !other) return { ok: false, status: 400, error: "You can't merge your own account" };
    if (person === other) return { ok: false, status: 409, error: 'These are already the same contact' };
    const [personId, otherId] = [person.person.id, other.person.id];

    for (const number of this.numbersOf(otherId)) this.links.set(number, personId);
    for (const entry of this.audit) {
      if (entry.contactId !== personId && entry.contactId !== otherId) continue;
      Object.assign(entry, { chatId: entry.chatId ?? entry.contactId, contactId: personId, contactName: person.person.name });
    }
    const endOf = (state: ContactState) => (state.block ? (state.block.unblockAt ?? Infinity) : 0);
    const longest = endOf(other) > endOf(person) ? other : person;
    Object.assign(person, {
      monitored: person.monitored || other.monitored,
      context: person.context && other.context ? `${person.context}\n${other.context}` : (person.context ?? other.context),
      about: person.about && other.about ? `${person.about}\n${other.about}` : (person.about ?? other.about),
      strikeCount: person.strikeCount + other.strikeCount,
      callStrikes: person.callStrikes + other.callStrikes,
      callUnanswered: person.callUnanswered + other.callUnanswered,
      lastStrikeAt: Math.max(person.lastStrikeAt ?? 0, other.lastStrikeAt ?? 0) || null,
      lastUnansweredAt: Math.max(person.lastUnansweredAt ?? 0, other.lastUnansweredAt ?? 0) || null,
      block: longest.block,
      blockCause: longest.blockCause,
      blockHistory: [...person.blockHistory, ...other.blockHistory].sort((a, b) => a.startedAt - b.startedAt),
    });
    this.announceNumbers();
    return { ok: true, body: { numbers: this.numbersOf(personId) } };
  }

  separate(contactId: string, number: string): CommandResult {
    const person = this.contact(contactId);
    const own = this.contacts.get(number);
    if (!person || !own || !this.links.has(number) || this.contact(number) !== person) return { ok: false, status: 409, error: 'This number is not merged into this contact' };

    this.links.delete(number);
    const severalLeft = this.numbersOf(person.person.id).length > 1;
    for (const entry of this.audit) {
      if (entry.chatId === number) Object.assign(entry, { chatId: null, contactId: number, contactName: own.person.name });
      else if (entry.contactId === person.person.id && !severalLeft) entry.chatId = null;
    }
    const strikeCount = Math.min(own.strikeCount, person.strikeCount);
    Object.assign(own, { monitored: person.monitored, escalationEnabled: person.escalationEnabled, context: person.context, about: person.about, paused: person.paused, block: person.block, blockHistory: [...person.blockHistory], strikeCount });
    person.strikeCount -= strikeCount;
    this.announceNumbers();
    return { ok: true, body: { numbers: this.numbersOf(person.person.id) } };
  }

  private announceNumbers(): void {
    this.emit('contacts');
    this.emit('roster');
    this.emit('audit-log');
  }

  settingValue(key: string): string {
    return this.settings.find((setting) => setting.key === key)?.value ?? '';
  }

  settingNumber(key: string): number {
    return Number(this.settingValue(key));
  }

  settingBool(key: string): boolean {
    return this.settingValue(key) === '1';
  }

  callThreshold(state: ContactState): number {
    return state.callThresholdOverride ?? this.settingNumber('NUISANCE_CALL_THRESHOLD');
  }

  private modelSource(entryId: number) {
    return demoModelSource((key) => this.settingValue(key), entryId);
  }

  record(entry: NewAuditEntry): AuditLogEntry {
    const state = this.contact(entry.contactId);
    const id = this.nextId++;
    const classified = CLASSIFIED_ACTIONS.has(entry.action);
    const personId = this.personOf(entry.contactId);
    const full: AuditLogEntry = {
      ...entry,
      id,
      contactId: personId,
      chatId: this.numbersOf(personId).length > 1 ? entry.contactId : null,
      contactName: state?.person.name ?? entry.contactId,
      judgedBy: classified && entry.classificationOk ? this.modelSource(id) : null,
      hasTrace: this.settingBool('CLASSIFIER_DEBUG') && classified,
    };
    this.audit.push(full);
    if (state && entry.action !== 'warning_sent') state.lastMessageAt = Math.max(state.lastMessageAt ?? 0, entry.createdAt);
    return full;
  }

  expireBlocks(now: number): void {
    let changed = false;
    for (const state of this.contacts.values()) {
      if (state.block && state.block.unblockAt !== null && state.block.unblockAt <= now) {
        state.block = null;
        changed = true;
      }
    }
    if (changed) this.emit('roster');
  }

  listContacts(now: number): Contact[] {
    this.expireBlocks(now);
    const self: Contact = { id: SELF_ID, name: SELF_NAME, lastMessageAt: null, isSelf: true, allowSelf: false };
    const others = this.allContacts().map((state) => ({
      id: state.person.id,
      name: state.person.name,
      lastMessageAt: Math.max(...this.numbersOf(state.person.id).map((number) => this.contacts.get(number)?.lastMessageAt ?? 0)) || null,
      isSelf: false,
      allowSelf: false,
      strikeCount: state.strikeCount,
      block: state.block,
      photoUrl: state.photoUrl,
      numbers: this.numbersOf(state.person.id),
    }));
    return [...others, self];
  }

  private rosterEntry(state: ContactState): RosterEntry {
    decayUnanswered(this, state, Date.now());
    return {
      id: state.person.id,
      name: state.person.name,
      escalationEnabled: state.escalationEnabled,
      context: state.context,
      about: state.about,
      paused: state.paused,
      strikeCount: state.strikeCount,
      block: state.block,
      callNuisance: {
        unansweredCount: state.callUnanswered,
        strikeCount: state.callStrikes,
        threshold: this.callThreshold(state),
        thresholdOverride: state.callThresholdOverride,
      },
      blockBackoff: {
        maxDurationMs: state.blockBackoffMaxOverrideMs ?? this.settingNumber('BLOCK_BACKOFF_MAX_MS'),
        maxDurationOverrideMs: state.blockBackoffMaxOverrideMs,
      },
    };
  }

  listRoster(now: number): RosterEntry[] {
    this.expireBlocks(now);
    return this.allContacts().filter((state) => state.monitored).map((state) => this.rosterEntry(state));
  }

  stats(now: number): Stats {
    this.expireBlocks(now);
    const monitored = this.allContacts().filter((state) => state.monitored);
    const categories = new Map<string, number>();
    let flaggedDeleted = 0;
    let warningsSent = 0;
    let classifierErrors = 0;
    for (const entry of this.audit) {
      if (FLAGGED_DELETED_ACTIONS.has(entry.action)) flaggedDeleted++;
      if (entry.action === 'warning_sent') warningsSent++;
      if (entry.action === 'classifier_error') classifierErrors++;
      if (CATEGORY_ACTIONS.has(entry.action) && entry.flagged && entry.category) categories.set(entry.category, (categories.get(entry.category) ?? 0) + 1);
    }
    return {
      monitoredCount: monitored.length,
      activeBlocks: this.allContacts().filter((state) => state.block).length,
      totalLogged: this.audit.length,
      totalFlaggedDeleted: flaggedDeleted,
      totalWarningsSent: warningsSent,
      totalClassifierErrors: classifierErrors,
      byCategory: [...categories].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    };
  }

  ratedMessages(contactId?: string): AuditLogEntry[] {
    return this.audit.filter((entry) => entry.feedback && (contactId === undefined || entry.contactId === contactId));
  }

  /** The newest messages that were judged but not rated, an equal share from each of these contacts. */
  unratedMessages(contactIds: string[], limit: number): AuditLogEntry[] {
    const share = Math.floor(limit / contactIds.length);
    return contactIds.flatMap((contactId) =>
      this.audit
        .filter((entry) => entry.contactId === contactId && !entry.feedback && feedbackKinds(entry))
        .slice(-share)
        .reverse(),
    );
  }

  auditPage(params: URLSearchParams): AuditLogPage {
    const requested = Number(params.get('limit'));
    const limit = Number.isInteger(requested) && requested > 0 ? Math.min(requested, MAX_AUDIT_PAGE_LIMIT) : DEFAULT_AUDIT_PAGE_LIMIT;
    const requestedId = params.get('contactId');
    const contactId = requestedId && this.personOf(requestedId);
    const action = params.get('action');
    const search = params.get('search')?.toLowerCase();
    const beforeRaw = Number(params.get('before'));
    const before = params.get('before') && Number.isInteger(beforeRaw) ? beforeRaw : undefined;

    const matching: AuditLogEntry[] = [];
    for (let index = this.audit.length - 1; index >= 0 && matching.length <= limit; index--) {
      const entry = this.audit[index];
      if (before !== undefined && entry.id >= before) continue;
      if (contactId && entry.contactId !== contactId) continue;
      if (action && entry.action !== action) continue;
      if (search && !entry.message.toLowerCase().includes(search)) continue;
      matching.push(entry);
    }
    const hasMore = matching.length > limit;
    const entries = hasMore ? matching.slice(0, limit) : matching;
    return { entries, nextBefore: hasMore ? entries[entries.length - 1].id : null };
  }

  trace(entryId: number): CommandResult {
    const entry = this.audit.find((candidate) => candidate.id === entryId);
    if (!entry?.hasTrace) return { ok: false, status: 404, error: 'nothing was recorded for this message' };
    return { ok: true, body: { exchanges: demoTrace(entry, this.policy, entry.judgedBy ?? this.modelSource(entry.id)) } };
  }

  giveFeedback(entryId: number, kind: FeedbackKind, note: string | undefined, now = Date.now()): CommandResult {
    const entry = this.audit.find((candidate) => candidate.id === entryId);
    if (!entry) return { ok: false, status: 404, error: 'audit log entry not found' };
    if (entry.feedback?.undo) return { ok: false, status: 409, error: 'this message was already restored' };
    if (!Object.values(feedbackKinds(entry) ?? {}).includes(kind)) return { ok: false, status: 422, error: `this message can't be marked as ${kind}` };

    const undo = kind === 'false_positive' && isRemoved(entry) ? this.undoRemoval(entry, now) : null;
    entry.feedback = { kind, note: note?.trim() || null, createdAt: now, undo };
    this.emit('audit-log');
    if (undo) this.emit('roster');
    return { ok: true, body: { feedback: entry.feedback } };
  }

  removeFeedback(entryId: number): CommandResult {
    const entry = this.audit.find((candidate) => candidate.id === entryId);
    if (!entry?.feedback) return { ok: false, status: 404, error: 'no feedback on this message' };
    if (entry.feedback.undo) return { ok: false, status: 409, error: 'this message was already restored' };
    entry.feedback = null;
    this.emit('audit-log');
    return { ok: true, body: { feedback: null } };
  }

  // The demo sends each warning straight after the message that earned it, so a warning never covers a second one.
  private undoRemoval(entry: AuditLogEntry, now: number): FeedbackUndo {
    const undo: FeedbackUndo = { strikeReverted: false, messageRestored: 'done', warningWithdrawn: null, contactUnblocked: null, keepingStrike: 0 };
    const state = this.contact(entry.contactId);
    if (!state || entry.action !== 'delete+warn') return undo;

    if (state.block && state.blockCause?.entryId === entry.id) {
      state.strikeCount = state.blockCause.strikeCount - 1;
      state.block = null;
      state.blockCause = null;
      const lastBlock = state.blockHistory.at(-1);
      if (lastBlock) lastBlock.endsAt = now;
      undo.contactUnblocked = 'done';
      undo.strikeReverted = true;
    } else if (state.strikeCount > this.strikesEarnedAfter(entry)) {
      state.strikeCount -= 1;
      undo.strikeReverted = true;
    }

    const warning = this.audit.find((candidate) => candidate.contactId === entry.contactId && candidate.id > entry.id && candidate.action === 'warning_sent');
    if (warning) {
      warning.action = 'warning_withdrawn';
      undo.warningWithdrawn = 'done';
      if (state.lastWarnAt === entry.createdAt) state.lastWarnAt = null;
    }
    return undo;
  }

  // Same rule as src/store/corrections.ts: decay forgives the oldest strike first.
  private strikesEarnedAfter(opener: AuditLogEntry): number {
    return this.audit.filter((entry) => entry.contactId === opener.contactId && entry.id > opener.id && entry.action === 'delete+warn' && !entry.feedback?.undo?.strikeReverted).length;
  }

  status(now: number): ServerStatus {
    return {
      version: 'demo',
      startedAt: this.startedAt,
      serverTime: now,
      whatsapp: { status: 'open', since: now - 3 * 60 * 60 * 1000 - 12 * 60 * 1000, statusCode: null, outage: null },
    };
  }

  listSettings(): Setting[] {
    return this.settings;
  }

  setSetting(key: string, value: string): CommandResult {
    const definition = this.settings.find((setting) => setting.key === key);
    if (!definition) return { ok: false, status: 400, error: `unknown setting: ${key}` };
    // Mirrors src/store/settings.ts: a secret is only ever listed as a mask, and the mask sent back means "unchanged".
    if (definition.secret && value === SECRET_MASK) return { ok: true, body: { key, value } };
    const error = validateSettingValue(definition, value);
    if (error) return { ok: false, status: 400, error };
    const stored = definition.secret && value !== '' ? SECRET_MASK : value;
    this.settings = this.settings.map((setting) => (setting.key === key ? { ...setting, value: stored } : setting));
    if (key === 'LLM_BASE_URL' && definition.value !== '' && definition.value !== value) {
      this.settings = this.settings.map((setting) => (setting.key === 'LLM_API_KEY' ? { ...setting, value: '' } : setting));
    }
    this.emit('settings');
    return { ok: true, body: { key, value } };
  }

  // Mirrors setModelChain() in src/store/settings.ts.
  setModelChain(models: string[]): CommandResult {
    if (models.some((name) => name.includes(','))) return { ok: false, status: 400, error: 'a model name must not contain a comma' };
    const [first = '', ...backups] = new Set(models.map((name) => name.trim()).filter(Boolean));
    const values: Record<string, string> = { LLM_MODEL: first, LLM_BACKUP_MODELS: backups.join(', ') };
    this.settings = this.settings.map((setting) => (setting.key in values ? { ...setting, value: values[setting.key] } : setting));
    this.emit('settings');
    return { ok: true, body: {} };
  }

  getPolicy(): string {
    return this.policy;
  }

  setPolicy(text: string): CommandResult {
    if (text.length > MAX_POLICY_LENGTH) return { ok: false, status: 400, error: `text must be at most ${MAX_POLICY_LENGTH} characters` };
    this.policy = text;
    this.emit('policy');
    return { ok: true, body: { text } };
  }

  addToRoster(contactId: string): CommandResult {
    const state = this.contact(contactId);
    if (!state) return { ok: false, status: 400, error: 'contactId must be an individual contact, not a group or broadcast list' };
    state.monitored = true;
    this.emit('roster');
    return { ok: true, body: this.rosterEntry(state) };
  }

  removeFromRoster(contactId: string): CommandResult {
    const state = this.contact(contactId);
    if (!state?.monitored) return { ok: false, status: 404, error: 'not monitored' };
    state.monitored = false;
    this.emit('roster');
    return { ok: true, body: { removed: true } };
  }

  runOverride(contactId: string, command: OverrideCommand, now = Date.now()): CommandResult {
    const state = this.contact(contactId);
    if (!state) return { ok: false, status: 404, error: 'not monitored' };
    const clearsState = command === 'reset-strikes' || command === 'unblock';
    if (!clearsState && !state.monitored) return { ok: false, status: 404, error: 'not monitored' };

    let message: string;
    if (command === 'pause') {
      state.paused = true;
      message = 'Moderation paused — incoming messages and calls will not be classified or actioned until resumed.';
    } else if (command === 'resume') {
      state.paused = false;
      message = 'Moderation resumed.';
    } else if (command === 'reset-strikes') {
      Object.assign(state, { strikeCount: 0, lastStrikeAt: null, callStrikes: 0, callUnanswered: 0, lastUnansweredAt: null });
      message = 'Strikes reset.';
    } else if (!state.block) {
      message = 'Contact is not currently blocked.';
    } else {
      state.block = null;
      const lastBlock = state.blockHistory.at(-1);
      if (lastBlock) lastBlock.endsAt = now;
      message = 'Contact unblocked.';
    }
    this.emit('roster');
    return { ok: true, body: { message, ...this.rosterEntry(state) } };
  }

  blockByHand(contactId: string, unblockAt: number | null, now = Date.now()): CommandResult {
    const state = this.contact(contactId);
    if (!state) return { ok: false, status: 400, error: "You can't block your own account" };
    const currentBlock = state.block && state.blockHistory.at(-1);
    if (currentBlock) currentBlock.endsAt = unblockAt;
    else state.blockHistory.push({ startedAt: now, endsAt: unblockAt });
    state.block = { unblockAt };
    state.blockCause = null;
    this.emit('roster');
    return { ok: true, body: this.rosterEntry(state) };
  }

  setEscalation(contactId: string, enabled: boolean): CommandResult {
    const state = this.contact(contactId);
    if (!state?.monitored) return { ok: false, status: 404, error: 'not monitored' };
    state.escalationEnabled = enabled;
    this.emit('roster');
    return { ok: true, body: { escalationEnabled: enabled } };
  }

  setContext(contactId: string, context: string): CommandResult {
    const state = this.contact(contactId);
    if (!state?.monitored) return { ok: false, status: 404, error: 'not monitored' };
    if (context.length > MAX_CONTEXT_LENGTH) return { ok: false, status: 400, error: `context must be at most ${MAX_CONTEXT_LENGTH} characters` };
    state.context = context.trim() === '' ? null : context.trim();
    this.emit('roster');
    return { ok: true, body: { context: state.context } };
  }

  setAbout(contactId: string, about: string): CommandResult {
    const state = this.contact(contactId);
    if (!state?.monitored) return { ok: false, status: 404, error: 'not monitored' };
    if (about.length > MAX_ABOUT_LENGTH) return { ok: false, status: 400, error: `about must be at most ${MAX_ABOUT_LENGTH} characters` };
    state.about = about.trim() || null;
    this.emit('roster');
    return { ok: true, body: { about: state.about } };
  }

  setCallThreshold(contactId: string, threshold: number | null): CommandResult {
    const state = this.contact(contactId);
    if (!state?.monitored) return { ok: false, status: 404, error: 'not monitored' };
    state.callThresholdOverride = threshold;
    this.emit('roster');
    return { ok: true, body: { callNuisance: this.rosterEntry(state).callNuisance } };
  }

  setBlockBackoffMax(contactId: string, maxDurationMs: number | null): CommandResult {
    const state = this.contact(contactId);
    if (!state?.monitored) return { ok: false, status: 404, error: 'not monitored' };
    state.blockBackoffMaxOverrideMs = maxDurationMs;
    this.emit('roster');
    return { ok: true, body: { blockBackoff: this.rosterEntry(state).blockBackoff } };
  }
}
