import { eq } from 'drizzle-orm';
import { getOrm } from './db.ts';
import { emitControlEvent } from './events.ts';
import { excluded } from './excluded.ts';
import { strikes } from './schema.ts';
import { getNumberSetting } from './settings.ts';
import { replayStrikes, settleStrikes } from './strike-decay.ts';
import type { DecayableStrikes } from './strike-decay.ts';

function readSettled(contactId: string): DecayableStrikes {
  const row = getOrm().select({ count: strikes.count, updated_at: strikes.updated_at }).from(strikes).where(eq(strikes.contact_id, contactId)).get();
  if (!row) return { count: 0, updatedAt: 0 };
  return settleStrikes({ count: row.count, updatedAt: row.updated_at }, Date.now(), getNumberSetting('STRIKE_DECAY_MS'));
}

/**
 * Returns a contact's current strike count, net of time-based decay (0 if
 * they have no row yet). Decay is computed on read from `updated_at`, the
 * time of the last strike, so nothing has to run in the background.
 */
export function getStrikeCount(contactId: string): number {
  return readSettled(contactId).count;
}

/** Every contact's current strikes in one read, for lists: a query per contact blocks the event loop for a second at 5,000 contacts. */
export function getStrikeCounts(): Map<string, number> {
  const now = Date.now();
  const decayMs = getNumberSetting('STRIKE_DECAY_MS');
  const rows = getOrm().select({ contact_id: strikes.contact_id, count: strikes.count, updated_at: strikes.updated_at }).from(strikes).all();
  return new Map(rows.map((row) => [row.contact_id, settleStrikes({ count: row.count, updatedAt: row.updated_at }, now, decayMs).count]));
}

/**
 * Records a flagged message: increments the contact's decayed strike count by
 * one and restarts the decay timer.
 */
export function recordStrike(contactId: string): number {
  const count = readSettled(contactId).count + 1;
  getOrm()
    .insert(strikes)
    .values({ contact_id: contactId, count, updated_at: Date.now() })
    .onConflictDoUpdate({ target: strikes.contact_id, set: { count, updated_at: excluded(strikes.updated_at) } })
    .run();
  emitControlEvent('roster');
  return count;
}

/**
 * Clears a contact's strike count back to zero. A no-op when they have none.
 * Doesn't emit a control event: the caller resets several counters at once
 * and announces the change a single time.
 */
export function resetStrikes(contactId: string): void {
  const now = Date.now();
  getOrm().update(strikes).set({ count: 0, updated_at: now, reset_at: now }).where(eq(strikes.contact_id, contactId)).run();
}

/** Adds what `fromId` stands at to `toId` and drops its row. A reset only counts if both had one, or it would hide strikes of the other. */
export function mergeStrikes(fromId: string, toId: string): void {
  const orm = getOrm();
  const from = orm.select().from(strikes).where(eq(strikes.contact_id, fromId)).get();
  if (!from) return;
  const [added, kept] = [readSettled(fromId), readSettled(toId)];
  const resets = [from.reset_at, getStrikeResetAt(toId)];
  const merged = {
    count: added.count + kept.count,
    updated_at: Math.max(added.updatedAt, kept.updatedAt),
    reset_at: resets.includes(null) ? null : Math.min(...resets.map(Number)),
  };
  orm.insert(strikes).values({ contact_id: toId, ...merged }).onConflictDoUpdate({ target: strikes.contact_id, set: merged }).run();
  orm.delete(strikes).where(eq(strikes.contact_id, fromId)).run();
}

/** Gives `toId` the same strikes as `fromId`, for the caller to recount. */
export function startStrikesFrom(fromId: string, toId: string): void {
  const row = getOrm().select().from(strikes).where(eq(strikes.contact_id, fromId)).get();
  if (!row) return;
  const { count, updated_at, reset_at } = row;
  getOrm().insert(strikes).values({ ...row, contact_id: toId }).onConflictDoUpdate({ target: strikes.contact_id, set: { count, updated_at, reset_at } }).run();
}

export function getStrikeResetAt(contactId: string): number | null {
  return getOrm().select({ reset_at: strikes.reset_at }).from(strikes).where(eq(strikes.contact_id, contactId)).get()?.reset_at ?? null;
}

/**
 * Recounts a contact's strikes from the times of those that still stand, once
 * one was found to be a mistake: it had also restarted the decay timer, so
 * taking it off the count alone would leave the others lingering. The log can
 * hold strikes this counter dropped before it kept track of resets, so
 * `maxCount` caps the result. Returns the new count.
 */
export function recountStrikes(contactId: string, standingTimes: number[], maxCount: number): number {
  const replayed = replayStrikes(standingTimes, Date.now(), getNumberSetting('STRIKE_DECAY_MS'));
  const { count, updatedAt } = replayed.count <= maxCount ? replayed : { count: maxCount, updatedAt: readSettled(contactId).updatedAt };
  getOrm().update(strikes).set({ count, updated_at: updatedAt }).where(eq(strikes.contact_id, contactId)).run();
  emitControlEvent('roster');
  return count;
}
