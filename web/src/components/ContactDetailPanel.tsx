import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { BlockSection } from './BlockSection';
import { ContactChatLink } from './ContactChatLink';
import { ContactNumbersSection } from './ContactNumbersSection';
import { Disclosure } from './Disclosure';
import { FieldNote } from './FieldNote';
import { GlassSwitch } from './GlassSwitch';
import { OverlayScrollArea } from './OverlayScrollArea';
import { PillButton } from './PillButton';
import { SaveButton } from './SaveButton';
import { SelfModerationNotice } from './SelfModerationNotice';
import { SettingRow } from './SettingRow';
import { StrikesRow } from './StrikesRow';
import { SuggestRule } from './SuggestRule';
import { moderationState } from '@/lib/contact';
import { blockCapSaveKey, callThresholdSaveKey } from '@/lib/contactSaveKeys';
import type { SaveResult } from '@/lib/saveFeedback';
import { useSaveButton } from '@/lib/useSaveButton';
import { useSaveFailure } from '@/lib/useSaveFeedback';
import { formatDuration } from '@/lib/duration';
import type { StrikeLimits } from '@/lib/strikeLimits';
import type { StrikeEffect } from '@/lib/strikes';
import type { BlockState, Contact, OverrideCommand, RosterEntry } from '@/lib/types';

interface ContactDetailPanelProps {
  contact: Contact | null;
  // Everyone it can be merged with.
  contacts: Contact[];
  entry: RosterEntry | undefined;
  strikeLimits: StrikeLimits;
  onClose: () => void;
  onToggleMonitor: (contactId: string, monitored: boolean) => Promise<void>;
  onRunCommand: (contactId: string, action: OverrideCommand) => Promise<string | undefined>;
  onBlock: (contactId: string, unblockAt: number | null) => Promise<void>;
  onSetEscalation: (contactId: string, enabled: boolean) => Promise<void>;
  onSetContext: (contactId: string, context: string) => Promise<SaveResult<void>>;
  onSetCallNuisanceThreshold: (contactId: string, threshold: number | null) => Promise<boolean>;
  onSetBlockBackoffMax: (contactId: string, maxDurationMs: number | null) => Promise<boolean>;
  onMerge: (contactId: string, otherContactId: string) => Promise<boolean>;
  onSeparate: (contactId: string, number: string) => Promise<boolean>;
  onViewHistory: (contactId: string) => void;
  contactName?: (contactId: string) => string | undefined;
}

// Lets App.tsx check for unsaved state before a remount would silently lose the moderation-context draft.
export interface ContactDetailPanelHandle {
  hasUnsavedChanges: () => boolean;
  save: () => Promise<boolean>;
  discard: () => void;
}

const HOUR_MS = 60 * 60 * 1000;

// Mirrors setContext in src/store/monitored-contacts.ts, which stores the trimmed value (all-whitespace as null, surfaced here as '').
function normalizeContext(context: string): string {
  return context.trim();
}

function fieldNote(validationError: string | null, saveFailed: boolean) {
  if (validationError) return <FieldNote tone="error">{validationError}</FieldNote>;
  if (saveFailed) return <FieldNote tone="error">Not saved, so the previous value is back.</FieldNote>;
  return undefined;
}

interface CallNuisanceThresholdFieldProps {
  contactId: string;
  thresholdOverride: number | null;
  // The *effective* threshold (override ?? global default) — only usable as "the current default" in the placeholder/description when no override is set; once one is set this no longer reflects the global value at all, and the roster API doesn't separately expose the raw global setting.
  effectiveThreshold: number;
  onSave: (contactId: string, threshold: number | null) => Promise<boolean>;
}

// A single-field, save-on-blur override (empty = "use the global default"), simpler than the moderation-context textarea above: one atomic value, no multi-line draft worth guarding against an accidental navigate-away.
function CallNuisanceThresholdField({ contactId, thresholdOverride, effectiveThreshold, onSave }: CallNuisanceThresholdFieldProps) {
  const [draft, setDraft] = useState(thresholdOverride !== null ? String(thresholdOverride) : '');
  const lastSynced = useRef(thresholdOverride);
  const [error, setError] = useState<string | null>(null);
  // Locks the field: an answer to this save replaces the draft, and would take newer typing with it.
  const [saving, setSaving] = useState(false);
  const saveFailure = useSaveFailure(callThresholdSaveKey(contactId));

  useEffect(() => {
    if (lastSynced.current === thresholdOverride) return;
    lastSynced.current = thresholdOverride;
    setDraft(thresholdOverride !== null ? String(thresholdOverride) : '');
  }, [thresholdOverride]);

  async function commit() {
    const trimmed = draft.trim();
    const next = trimmed === '' ? null : Number(trimmed);
    if (next !== null && (!Number.isInteger(next) || next < 0)) {
      setError('Must be a whole number, or empty to use the default.');
      return;
    }
    setError(null);
    if (next === lastSynced.current) return;
    setSaving(true);
    const saved = await onSave(contactId, next);
    setSaving(false);
    if (saved) lastSynced.current = next;
    else setDraft(thresholdOverride !== null ? String(thresholdOverride) : '');
  }

  const usual = thresholdOverride === null ? ` (${effectiveThreshold})` : '';
  const description = `More calls than this without an answer count as a nuisance. Leave empty for the limit in Settings${usual}.`;

  return (
    <SettingRow
      title="Unanswered calls allowed"
      description={description}
      control={
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            step={1}
            placeholder={String(effectiveThreshold)}
            aria-label="Unanswered calls allowed"
            className="w-18 bg-background tabular-nums"
            value={draft}
            disabled={saving}
            aria-invalid={error !== null || undefined}
            onChange={(e) => {
              setDraft(e.target.value);
              if (error) setError(null);
            }}
            onBlur={commit}
          />
        </div>
      }
      note={fieldNote(error, saveFailure !== undefined)}
    />
  );
}

interface BlockBackoffMaxFieldProps {
  contactId: string;
  maxDurationOverrideMs: number | null;
  effectiveMaxDurationMs: number;
  onSave: (contactId: string, maxDurationMs: number | null) => Promise<boolean>;
}

function hoursFromMs(ms: number): string {
  return String(Number((ms / HOUR_MS).toFixed(9)));
}

function BlockBackoffMaxField({ contactId, maxDurationOverrideMs, effectiveMaxDurationMs, onSave }: BlockBackoffMaxFieldProps) {
  const [draft, setDraft] = useState(maxDurationOverrideMs !== null ? hoursFromMs(maxDurationOverrideMs) : '');
  const lastSynced = useRef(maxDurationOverrideMs);
  const [error, setError] = useState<string | null>(null);
  // Locks the field: an answer to this save replaces the draft, and would take newer typing with it.
  const [saving, setSaving] = useState(false);
  const saveFailure = useSaveFailure(blockCapSaveKey(contactId));

  useEffect(() => {
    if (lastSynced.current === maxDurationOverrideMs) return;
    lastSynced.current = maxDurationOverrideMs;
    setDraft(maxDurationOverrideMs !== null ? hoursFromMs(maxDurationOverrideMs) : '');
  }, [maxDurationOverrideMs]);

  async function commit() {
    const trimmed = draft.trim();
    const hours = trimmed === '' ? null : Number(trimmed);
    if (hours !== null && (!Number.isFinite(hours) || hours <= 0 || !Number.isSafeInteger(Math.round(hours * HOUR_MS)) || Math.round(hours * HOUR_MS) < 1)) {
      setError('Enter a positive number of hours, or leave empty for the limit in Settings.');
      return;
    }
    const next = hours === null ? null : Math.round(hours * HOUR_MS);
    setError(null);
    if (next === lastSynced.current) return;
    setSaving(true);
    const saved = await onSave(contactId, next);
    setSaving(false);
    if (saved) lastSynced.current = next;
    else setDraft(maxDurationOverrideMs !== null ? hoursFromMs(maxDurationOverrideMs) : '');
  }

  const usual = maxDurationOverrideMs === null ? ` (${formatDuration(effectiveMaxDurationMs)})` : '';
  const description = `The most a block can last when "Longer blocks each time" is on in Settings. Leave empty for the limit there${usual}.`;

  return (
    <SettingRow
      title="Longest block"
      description={description}
      control={
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min="0.01"
            step="0.25"
            placeholder={hoursFromMs(effectiveMaxDurationMs)}
            className="w-18 bg-background tabular-nums"
            value={draft}
            disabled={saving}
            aria-invalid={error !== null || undefined}
            aria-label="Longest block, in hours"
            onChange={(e) => {
              setDraft(e.target.value);
              if (error) setError(null);
            }}
            onBlur={commit}
          />
          <span className="text-sm text-muted-foreground">hours</span>
        </div>
      }
      note={fieldNote(error, saveFailure !== undefined)}
    />
  );
}

function strikeEffectOn(entry: RosterEntry | undefined, block: BlockState | null): StrikeEffect {
  if (block) return 'blocked';
  if (!entry) return 'unmoderated';
  return entry.escalationEnabled ? 'blocks' : 'none';
}

// Mounted with `key={contact.id}` so `message` resets on a new selection.
export const ContactDetailPanel = forwardRef<ContactDetailPanelHandle, ContactDetailPanelProps>(function ContactDetailPanel(
  { contact, contacts, entry, strikeLimits, onClose, onToggleMonitor, onRunCommand, onBlock, onSetEscalation, onSetContext, onSetCallNuisanceThreshold, onSetBlockBackoffMax, onMerge, onSeparate, onViewHistory, contactName },
  ref,
) {
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(() => new Set());
  const [contextDraft, setContextDraft] = useState(entry?.context ?? '');
  const contextSave = useSaveButton();
  // Same synced-value check as SettingsPanel/PolicyEditor, so a live update never clobbers a draft.
  const lastSyncedContext = useRef(entry?.context ?? '');

  const savedContext = entry?.context ?? '';
  const contextDirty = normalizeContext(contextDraft) !== savedContext;

  useEffect(() => {
    if (normalizeContext(contextDraft) === lastSyncedContext.current) setContextDraft(savedContext);
    lastSyncedContext.current = savedContext;
  }, [savedContext]);

  async function saveContext(): Promise<boolean> {
    if (!contact) return false;
    return contextSave.run(() => onSetContext(contact.id, contextDraft));
  }

  useImperativeHandle(
    ref,
    () => ({
      hasUnsavedChanges: () => contextDirty,
      save: saveContext,
      discard: () => {
        contextSave.reset();
        setContextDraft(savedContext);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- saveContext closes over contact/contextDraft, which are already covered by contact/contextDirty below
    [contextDirty, savedContext, contact, contextDraft],
  );

  if (!contact) return null;

  const contactId = contact.id;
  const monitored = Boolean(entry);
  const { strikeCount, block } = moderationState(contact, entry);
  const callStrikeCount = entry?.callNuisance.strikeCount ?? 0;
  const unansweredCount = entry?.callNuisance.unansweredCount ?? 0;
  const strikeEffect = strikeEffectOn(entry, block);
  const hasStrikes = strikeCount > 0 || callStrikeCount > 0 || unansweredCount > 0;
  // Only blocks turning it ON: an already-monitored self (TEST_ALLOW_SELF turned back off) must stay switch-off-able.
  const selfBlocked = contact.isSelf && !contact.allowSelf && !monitored;

  // Guards against a rapid double-click firing two overlapping requests for the same control (each key here is independent, so other controls stay usable).
  async function withPending(key: string, fn: () => Promise<unknown>): Promise<void> {
    setPending((prev) => new Set(prev).add(key));
    try {
      await fn();
    } finally {
      setPending((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  async function runAndReport(action: OverrideCommand): Promise<void> {
    const result = await onRunCommand(contactId, action);
    if (result !== undefined) setMessage(result);
  }

  return (
    <OverlayScrollArea className="size-full min-w-0 lg:min-w-[500px]" contentClassName="flex flex-col px-4 pt-4 pb-[calc(4rem+var(--safe-bottom)+var(--pill-room,0px)+var(--keyboard-height))] lg:px-8 lg:pt-[27px]">
      <div className="mb-6 flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Back to contact list" className="-ml-2.5 size-11 rounded-full">
          <ArrowLeft className="size-6" />
        </Button>
        <ContactChatLink contact={contact} />
      </div>

      {selfBlocked ? (
        <SelfModerationNotice />
      ) : (
        <div className="space-y-4">
          <section aria-label="Moderation" className="rounded-2xl bg-group px-4">
            <SettingRow
              title="Moderate this contact"
              description={
                contact.isSelf && !contact.allowSelf && monitored
                  ? 'This was enabled for self-testing (TEST_ALLOW_SELF=1) — you can turn it off, but re-enabling it needs that setting again.'
                  : 'Messages that break your policy are removed, and the contact is warned.'
              }
              control={
                <GlassSwitch
                  label="Moderate this contact"
                  checked={monitored}
                  disabled={pending.has('monitor')}
                  onCheckedChange={(checked) => withPending('monitor', () => onToggleMonitor(contact.id, checked))}
                />
              }
              note={entry?.paused ? <FieldNote tone="caution">Paused for now. You can resume under Advanced.</FieldNote> : undefined}
            />
            {entry && (
              <>
                <Separator />
                <SettingRow
                  title="Block automatically"
                  description="Blocks them for a while once their strikes reach the limit."
                  control={
                    <GlassSwitch
                      label="Block automatically"
                      checked={entry.escalationEnabled}
                      disabled={pending.has('escalation')}
                      onCheckedChange={(checked) => withPending('escalation', () => onSetEscalation(contact.id, checked))}
                    />
                  }
                />
              </>
            )}
            {(monitored || hasStrikes) && (
              <>
                <Separator />
                <StrikesRow
                  messageStrikes={strikeCount}
                  callStrikes={callStrikeCount}
                  unansweredCalls={unansweredCount}
                  limits={strikeLimits}
                  effect={strikeEffect}
                  resetting={pending.has('reset-strikes')}
                  onReset={() => withPending('reset-strikes', () => runAndReport('reset-strikes'))}
                />
              </>
            )}
            <Separator />
            <SettingRow title="Message history" description="Includes removed messages." control={<PillButton onClick={() => onViewHistory(contact.id)}>View</PillButton>} />
          </section>

          <BlockSection block={block} canBlock={!contact.isSelf} onBlock={(unblockAt) => onBlock(contactId, unblockAt)} onUnblock={() => runAndReport('unblock')} />

          {monitored && (
            <section aria-label="Rules for this contact" className="rounded-2xl bg-group px-4 py-3.5">
              <p className="font-medium leading-6">Rules for this contact</p>
              <p className="mt-0.5 text-sm text-foreground/70">Added to your policy, for this contact only. Name the exact words, topics or requests, e.g. "flag any mention of my mother (mom, maman)".</p>
              <Textarea
                id="moderation-context"
                className="mt-3 bg-background"
                rows={3}
                placeholder="No extra rules."
                aria-label="Rules for this contact"
                value={contextDraft}
                disabled={contextSave.state === 'saving'}
                aria-describedby="moderation-context-status"
                onChange={(e) => {
                  setContextDraft(e.target.value);
                  if (contextSave.state === 'error') contextSave.reset();
                }}
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <div id="moderation-context-status" className="min-h-[1.25em] min-w-0 text-sm text-muted-foreground">
                  {contextSave.reason ? <FieldNote tone="error">Not saved. {contextSave.reason}</FieldNote> : contextDirty && contextSave.state !== 'saving' && 'Unsaved changes'}
                </div>
                <SaveButton state={contextSave.state} canSave={contextDirty} onClick={saveContext} />
              </div>
              <Separator className="my-3.5" />
              <SuggestRule
                scope={contact.id}
                savedRule={savedContext}
                disabled={contextSave.state === 'saving'}
                draft={contextDirty ? contextDraft : null}
                contactName={contactName}
                onDraft={(rule) => {
                  contextSave.reset();
                  setContextDraft(rule);
                }}
              />
            </section>
          )}

          {!contact.isSelf && (
            <ContactNumbersSection contact={contact} contacts={contacts} onMerge={(otherContactId) => onMerge(contactId, otherContactId)} onSeparate={(number) => onSeparate(contactId, number)} />
          )}

          {entry && (
            <section aria-label="Advanced" className="rounded-2xl bg-group px-4">
              <Disclosure title="Advanced" description="Pausing, and limits just for this contact.">
                <SettingRow
                  title="Pause"
                  description="Ignore their messages and calls for now, without losing strikes or lifting a block. Ends when the app restarts."
                  control={
                    <GlassSwitch
                      label="Pause"
                      checked={entry.paused}
                      disabled={pending.has('pause')}
                      onCheckedChange={(checked) => withPending('pause', () => runAndReport(checked ? 'pause' : 'resume'))}
                    />
                  }
                />
                <Separator />
                <CallNuisanceThresholdField
                  contactId={contact.id}
                  thresholdOverride={entry.callNuisance.thresholdOverride}
                  effectiveThreshold={entry.callNuisance.threshold}
                  onSave={onSetCallNuisanceThreshold}
                />
                <Separator />
                <BlockBackoffMaxField
                  contactId={contact.id}
                  maxDurationOverrideMs={entry.blockBackoff.maxDurationOverrideMs}
                  effectiveMaxDurationMs={entry.blockBackoff.maxDurationMs}
                  onSave={onSetBlockBackoffMax}
                />
              </Disclosure>
            </section>
          )}
        </div>
      )}

      <p className="mt-4 min-h-[1.5em] text-sm text-muted-foreground">{message}</p>
    </OverlayScrollArea>
  );
});
