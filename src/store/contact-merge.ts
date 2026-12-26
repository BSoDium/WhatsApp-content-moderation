import { and, eq, isNull, sql } from 'drizzle-orm';
import { atomically } from './atomically.ts';
import { getActiveBlock, markUnblocked } from './blocks.ts';
import { mergeCallState } from './call-strikes.ts';
import { personOf } from './contact-links.ts';
import { getOrm } from './db.ts';
import { emitControlEvent } from './events.ts';
import { listStandingStrikeTimes } from './incidents.ts';
import { auditLog, blocks, contactLinks, corrections, monitoredContacts } from './schema.ts';
import { getStrikeCount, getStrikeResetAt, mergeStrikes, recountStrikes, startStrikesFrom } from './strikes.ts';
import type { BlockRecord } from '../types.ts';

const NO_END = Number.POSITIVE_INFINITY;

function endOf(block: BlockRecord): number {
  return block.unblock_at ?? NO_END;
}

function foldBlocks(fromId: string, personId: string): void {
  const [from, kept] = [getActiveBlock(fromId), getActiveBlock(personId)];
  // One person has one block, so the one that ends first gives way.
  if (from && kept) markUnblocked(endOf(from) > endOf(kept) ? kept.id : from.id);
  getOrm().update(blocks).set({ contact_id: personId }).where(eq(blocks.contact_id, fromId)).run();
}

function joinTexts(kept: string | null, added: string | null): string | null {
  if (!kept || !added || kept === added) return kept ?? added;
  return `${kept}\n${added}`;
}

// The settings of the contact merged into win. Only the free text is kept from both.
function foldRosterEntry(fromId: string, personId: string): void {
  const orm = getOrm();
  const entryOf = (contactId: string) => orm.select().from(monitoredContacts).where(eq(monitoredContacts.contact_id, contactId)).get();
  const [from, kept] = [entryOf(fromId), entryOf(personId)];
  if (!from) return;
  if (kept) {
    orm.update(monitoredContacts).set({ context: joinTexts(kept.context, from.context), about: joinTexts(kept.about, from.about) }).where(eq(monitoredContacts.contact_id, personId)).run();
    orm.delete(monitoredContacts).where(eq(monitoredContacts.contact_id, fromId)).run();
  } else {
    orm.update(monitoredContacts).set({ contact_id: personId }).where(eq(monitoredContacts.contact_id, fromId)).run();
  }
}

function foldRecords(fromId: string, personId: string): void {
  const orm = getOrm();
  orm.update(auditLog).set({ chat_id: sql`coalesce(${auditLog.chat_id}, ${auditLog.contact_id})`, contact_id: personId }).where(eq(auditLog.contact_id, fromId)).run();
  orm.update(corrections).set({ contact_id: personId }).where(eq(corrections.contact_id, fromId)).run();
  foldBlocks(fromId, personId);
  foldRosterEntry(fromId, personId);
  mergeStrikes(fromId, personId);
  mergeCallState(fromId, personId);
}

function moveChatRows(chatId: string, fromId: string): void {
  const orm = getOrm();
  const ownRows = orm.select({ id: auditLog.id }).from(auditLog).where(and(eq(auditLog.contact_id, fromId), eq(auditLog.chat_id, chatId)));
  orm.update(corrections).set({ contact_id: chatId }).where(sql`${corrections.audit_log_id} IN ${ownRows}`).run();
  orm.update(auditLog).set({ contact_id: chatId, chat_id: null }).where(and(eq(auditLog.contact_id, fromId), eq(auditLog.chat_id, chatId))).run();
}

function announce(): void {
  emitControlEvent('contacts');
  emitControlEvent('roster');
  emitControlEvent('audit-log');
}

/**
 * Makes `otherId`, with any numbers already merged into it, part of `personId`:
 * one history, one count of strikes, one set of settings, one block. Every
 * message keeps the number it came from, so `separateNumber` can take it back.
 * Doesn't touch WhatsApp; see src/override/contact-merging.ts.
 */
export function mergeContacts(personId: string, otherId: string): void {
  atomically(() => {
    const orm = getOrm();
    orm.update(contactLinks).set({ person_id: personId }).where(eq(contactLinks.person_id, otherId)).run();
    orm.insert(contactLinks).values({ contact_id: otherId, person_id: personId, merged_at: Date.now() }).run();
    foldRecords(otherId, personId);
  });
  announce();
}

/**
 * Gives a merged number its own messages back, and the strikes those earned.
 * It starts with a copy of the settings and of a running block, so neither
 * side goes unmoderated or stays blocked for good. Earlier blocks and counted
 * calls don't say which number they came from and stay with the person.
 */
export function separateNumber(number: string): void {
  const personId = personOf(number);
  if (personId === number) return;
  atomically(() => {
    const orm = getOrm();
    const total = getStrikeCount(personId);
    orm.delete(contactLinks).where(eq(contactLinks.contact_id, number)).run();
    moveChatRows(number, personId);

    startStrikesFrom(personId, number);
    for (const contactId of [personId, number]) recountStrikes(contactId, listStandingStrikeTimes(contactId, getStrikeResetAt(contactId) ?? 0), total);

    const entry = orm.select().from(monitoredContacts).where(eq(monitoredContacts.contact_id, personId)).get();
    if (entry) orm.insert(monitoredContacts).values({ ...entry, contact_id: number }).onConflictDoNothing().run();

    const active = orm.select().from(blocks).where(and(eq(blocks.contact_id, personId), isNull(blocks.unblocked_at))).get();
    if (active) orm.insert(blocks).values({ contact_id: number, blocked_at: active.blocked_at, unblock_at: active.unblock_at, cause_audit_log_id: active.cause_audit_log_id }).run();
  });
  announce();
}

/**
 * Files what a burst or a call recorded under `contactId` where it belongs now,
 * for when its number was merged or separated while it was being handled.
 */
export function refileAfterMerge(chatId: string, contactId: string): void {
  const personId = personOf(chatId);
  if (personId === contactId) return;
  atomically(() => {
    if (personOf(contactId) !== contactId) foldRecords(contactId, personId);
    else moveChatRows(chatId, contactId);
  });
  announce();
}
