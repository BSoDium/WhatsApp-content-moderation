import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import { subscribeControlEvents } from './controlEvents';
import { numberLabel } from './contact';
import { blockCapSaveKey, callThresholdSaveKey } from './contactSaveKeys';
import { reuseUnchanged } from './reuseUnchanged';
import { trackSave, type SaveResult } from './saveFeedback';
import type { Contact, ControlError, OverrideCommand, RosterEntry } from './types';

// Fallback for what the SSE stream misses, so it can be far slower than a real poll.
const FALLBACK_POLL_MS = 30_000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const COMMAND_VERBS: Record<OverrideCommand, string> = {
  pause: 'pause',
  resume: 'resume',
  unblock: 'unblock',
  'reset-strikes': 'reset the counters of',
};

// The answer to these is the command's own message: an unblock that WhatsApp refused still comes back as a success.
const SELF_REPORTING_COMMANDS: ReadonlySet<OverrideCommand> = new Set(['unblock', 'reset-strikes']);

// Controlled inputs read straight from state, so a failed mutation never applies the optimistic change.
export function useControlData(initialSelectedId: string | null = null) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoaded, setContactsLoaded] = useState(false);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [error, setError] = useState<ControlError | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number | null>(null);
  const [streamLive, setStreamLive] = useState(false);

  // A ref, so that naming the contact in a failure doesn't give the mutations below a new identity on every refresh, which would re-render every memoized row.
  const latestContacts = useRef(contacts);
  useEffect(() => {
    latestContacts.current = contacts;
  }, [contacts]);
  const contactName = useCallback((contactId: string) => latestContacts.current.find(({ id }) => id === contactId)?.name ?? 'this contact', []);

  // Named function expressions, not bare arrows, so a retry closure can call the in-progress function by name.
  const refreshContacts = useCallback(async function refreshContacts() {
    try {
      const next = await apiFetch<Contact[]>('/api/contacts');
      setContacts((current) => reuseUnchanged(current, next));
      setLastRefreshedAt(Date.now());
      setError((current) => (current?.retry === refreshContacts ? null : current));
    } catch (error: unknown) {
      setError({ title: "Couldn't load contacts", description: errorMessage(error), retry: refreshContacts });
    } finally {
      setContactsLoaded(true);
    }
  }, []);

  const refreshRoster = useCallback(async function refreshRoster() {
    try {
      const next = await apiFetch<RosterEntry[]>('/api/roster');
      setRoster((current) => reuseUnchanged(current, next));
      setLastRefreshedAt(Date.now());
      setError((current) => (current?.retry === refreshRoster ? null : current));
    } catch (error: unknown) {
      setError({ title: "Couldn't reach the server", description: errorMessage(error), retry: refreshRoster });
    }
  }, []);

  useEffect(() => {
    // Both refreshes catch their own errors, so an initial fetch failure still counts as settled.
    Promise.all([refreshContacts(), refreshRoster()]).then(() => setInitialLoadComplete(true));

    const unsubscribe = subscribeControlEvents({
      onLiveChange: setStreamLive,
      onTopic: (topic) => {
        if (topic === 'contacts') refreshContacts();
        else if (topic === 'roster') {
          // Strikes and blocks of contacts that aren't on the roster only exist in the contacts feed.
          refreshRoster();
          refreshContacts();
        } else if (topic === 'settings') refreshRoster();
      },
    });

    const id = setInterval(() => {
      refreshContacts();
      refreshRoster();
    }, FALLBACK_POLL_MS);
    return () => {
      unsubscribe();
      clearInterval(id);
    };
  }, [refreshContacts, refreshRoster]);

  const setMonitored = useCallback(
    async function setMonitored(contactId: string, monitored: boolean): Promise<void> {
      await trackSave({
        key: `monitored:${contactId}`,
        failureMessage: `Couldn't turn moderation ${monitored ? 'on' : 'off'} for ${contactName(contactId)}`,
        run: async () => {
          if (monitored) {
            await apiFetch('/api/roster', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contactId }),
            });
          } else {
            await apiFetch(`/api/roster/${encodeURIComponent(contactId)}`, { method: 'DELETE' });
          }
          // Not refreshContacts() too: nothing reads /api/contacts' `monitored` field — ContactList derives it from `roster` instead.
          await refreshRoster();
        },
      });
    },
    [contactName, refreshRoster],
  );

  const runCommand = useCallback(
    async function runCommand(contactId: string, action: OverrideCommand): Promise<string | undefined> {
      const result = await trackSave({
        key: `command:${action === 'resume' ? 'pause' : action}:${contactId}`,
        failureMessage: `Couldn't ${COMMAND_VERBS[action]} ${contactName(contactId)}`,
        confirm: !SELF_REPORTING_COMMANDS.has(action),
        run: async () => {
          const { message } = await apiFetch<{ message: string | null }>(`/api/roster/${encodeURIComponent(contactId)}/${action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          });
          await Promise.all([refreshRoster(), refreshContacts()]);
          return message ?? '';
        },
      });
      return result.ok ? result.value : undefined;
    },
    [contactName, refreshRoster, refreshContacts],
  );

  // Resolves either way: the row shows a block that worked, and the save pill one that didn't.
  const blockContact = useCallback(
    async function blockContact(contactId: string, unblockAt: number | null): Promise<void> {
      await trackSave({
        key: `block:${contactId}`,
        failureMessage: `Couldn't block ${contactName(contactId)}`,
        confirm: false,
        run: async () => {
          await apiFetch(`/api/roster/${encodeURIComponent(contactId)}/block`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ unblockAt }),
          });
          await Promise.all([refreshRoster(), refreshContacts()]);
        },
      });
    },
    [contactName, refreshRoster, refreshContacts],
  );

  const setEscalation = useCallback(
    async function setEscalation(contactId: string, enabled: boolean): Promise<void> {
      await trackSave({
        key: `escalation:${contactId}`,
        failureMessage: `Couldn't turn escalation ${enabled ? 'on' : 'off'} for ${contactName(contactId)}`,
        run: async () => {
          await apiFetch(`/api/roster/${encodeURIComponent(contactId)}/escalation`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled }),
          });
          await refreshRoster();
        },
      });
    },
    [contactName, refreshRoster],
  );

  // Doesn't report to the save pill, because the Save button that was pressed shows the outcome itself.
  const saveText = useCallback(
    async function saveText(contactId: string, field: 'context' | 'about', text: string): Promise<SaveResult<void>> {
      try {
        await apiFetch(`/api/roster/${encodeURIComponent(contactId)}/${field}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [field]: text }),
        });
        await refreshRoster();
        return { ok: true, value: undefined };
      } catch (error: unknown) {
        console.error(`Could not save the contact's ${field}`, error);
        return { ok: false, reason: errorMessage(error) };
      }
    },
    [refreshRoster],
  );
  const setContext = useCallback((contactId: string, context: string) => saveText(contactId, 'context', context), [saveText]);
  const setAbout = useCallback((contactId: string, about: string) => saveText(contactId, 'about', about), [saveText]);

  const setCallNuisanceThreshold = useCallback(
    async function setCallNuisanceThreshold(contactId: string, threshold: number | null): Promise<boolean> {
      const { ok } = await trackSave({
        key: callThresholdSaveKey(contactId),
        failureMessage: `Couldn't save the unanswered call threshold for ${contactName(contactId)}`,
        run: async () => {
          await apiFetch(`/api/roster/${encodeURIComponent(contactId)}/call-nuisance-threshold`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ threshold }),
          });
          await refreshRoster();
        },
      });
      return ok;
    },
    [contactName, refreshRoster],
  );

  const setBlockBackoffMax = useCallback(
    async function setBlockBackoffMax(contactId: string, maxDurationMs: number | null): Promise<boolean> {
      const { ok } = await trackSave({
        key: blockCapSaveKey(contactId),
        failureMessage: `Couldn't save the growing-block cap for ${contactName(contactId)}`,
        run: async () => {
          await apiFetch(`/api/roster/${encodeURIComponent(contactId)}/block-backoff-max`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ maxDurationMs }),
          });
          await refreshRoster();
        },
      });
      return ok;
    },
    [contactName, refreshRoster],
  );

  const changeNumbers = useCallback(
    async function changeNumbers(contactId: string, otherContactId: string, action: 'merge' | 'separate', failureMessage: string): Promise<boolean> {
      const { ok } = await trackSave({
        key: `numbers:${contactId}`,
        failureMessage,
        run: async () => {
          await apiFetch(`/api/contacts/${encodeURIComponent(contactId)}/${action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contactId: otherContactId }),
          });
          await Promise.all([refreshRoster(), refreshContacts()]);
        },
      });
      return ok;
    },
    [refreshRoster, refreshContacts],
  );

  const mergeContact = useCallback(
    (contactId: string, otherContactId: string) => changeNumbers(contactId, otherContactId, 'merge', `Couldn't merge ${contactName(otherContactId)} into ${contactName(contactId)}`),
    [changeNumbers, contactName],
  );

  const separateNumber = useCallback(
    (contactId: string, number: string) => changeNumbers(contactId, number, 'separate', `Couldn't separate ${numberLabel(number)} from ${contactName(contactId)}`),
    [changeNumbers, contactName],
  );

  return {
    contacts,
    contactsLoaded,
    roster,
    selectedId,
    setSelectedId,
    error,
    setMonitored,
    runCommand,
    blockContact,
    setEscalation,
    setContext,
    setAbout,
    setCallNuisanceThreshold,
    setBlockBackoffMax,
    mergeContact,
    separateNumber,
    initialLoadComplete,
    lastRefreshedAt,
    streamLive,
  };
}
