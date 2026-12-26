import type { ClassifierExchange, CorrectionKind, ModelSource, UndoStep } from '../types.ts';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

// Keys mirror the snake_case column names so selected rows already have src/types.ts's *Record shapes, which callers and the control app consume as-is.

export const strikes = sqliteTable('strikes', {
  contact_id: text().primaryKey(),
  count: integer().notNull().default(0),
  updated_at: integer().notNull(),
  // When the strikes were last reset by hand, so a correction can tell that an older strike is already gone.
  reset_at: integer(),
});

export const callStrikes = sqliteTable('call_strikes', {
  contact_id: text().primaryKey(),
  unanswered_count: integer().notNull().default(0),
  strike_count: integer().notNull().default(0),
  updated_at: integer().notNull(),
  unanswered_updated_at: integer().notNull().default(0),
});

export const blocks = sqliteTable(
  'blocks',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    contact_id: text().notNull(),
    blocked_at: integer().notNull(),
    // null = no end date: only an unblock by hand ends it.
    unblock_at: integer(),
    unblocked_at: integer(),
    // The message whose strike set off this block. null = blocked by hand, by calls, from the phone, or before this was recorded.
    cause_audit_log_id: integer(),
  },
  (table) => [
    index('blocks_pending_idx').on(table.contact_id, table.unblocked_at),
    index('blocks_expiry_idx').on(table.unblocked_at, table.unblock_at),
  ],
);

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    contact_id: text().notNull(),
    // The number a message came from or went to, when it is not contact_id's own but one merged into it.
    chat_id: text(),
    direction: text().$type<'me' | 'them'>().notNull(),
    message: text().notNull(),
    classification_ok: integer().notNull(),
    flagged: integer(),
    category: text(),
    reason: text(),
    error: text(),
    action: text().notNull(),
    created_at: integer().notNull(),
    // WhatsApp's id for a warning this app sent, so a reaction to that warning can be traced back to it.
    wa_message_id: text(),
    // null = no model judged it, or it was logged before this was recorded.
    judged_by: text({ mode: 'json' }).$type<ModelSource>(),
  },
  (table) => [
    index('audit_log_contact_idx').on(table.contact_id, table.created_at),
    index('audit_log_wa_message_idx').on(table.wa_message_id),
    index('audit_log_contact_cursor_idx').on(table.contact_id, table.id),
  ],
);

// What the debug mode kept of the model calls behind an audit_log row.
export const classifierTraces = sqliteTable('classifier_traces', {
  audit_log_id: integer().primaryKey(),
  exchanges: text({ mode: 'json' }).$type<ClassifierExchange[]>().notNull(),
});

export const corrections = sqliteTable(
  'corrections',
  {
    id: integer().primaryKey({ autoIncrement: true }),
    audit_log_id: integer().notNull(),
    contact_id: text().notNull(),
    kind: text().$type<CorrectionKind>().notNull(),
    note: text(),
    strike_reverted: integer().notNull().default(0),
    // Each step of the undo that WhatsApp has to carry out. null = nothing to do.
    message_restored: text().$type<UndoStep>(),
    warning_withdrawn: text().$type<UndoStep>(),
    contact_unblocked: text().$type<UndoStep>(),
    created_at: integer().notNull(),
  },
  (table) => [uniqueIndex('corrections_audit_log_idx').on(table.audit_log_id), index('corrections_contact_idx').on(table.contact_id, table.created_at)],
);

export const monitoredContacts = sqliteTable('monitored_contacts', {
  contact_id: text().primaryKey(),
  escalation_enabled: integer().notNull().default(1),
  added_at: integer().notNull(),
  context: text(),
  // Who they are to the user and what they were already told. Background for the model, not a rule.
  about: text(),
  // null = use the global NUISANCE_CALL_THRESHOLD setting.
  call_nuisance_threshold: integer(),
  // null = use the global BLOCK_BACKOFF_MAX_MS setting.
  block_backoff_max_ms: integer(),
});

export const contacts = sqliteTable('contacts', {
  contact_id: text().primaryKey(),
  name: text(),
  notify: text(),
  verified_name: text(),
  lid: text(),
  updated_at: integer().notNull(),
  last_message_at: integer(),
  photo_url: text(),
  photo_fetched_at: integer(),
});

// Numbers the operator merged into another contact. Everything else is keyed by person_id while the link stands.
export const contactLinks = sqliteTable(
  'contact_links',
  {
    contact_id: text().primaryKey(),
    person_id: text().notNull(),
    merged_at: integer().notNull(),
  },
  (table) => [index('contact_links_person_idx').on(table.person_id)],
);

export const settings = sqliteTable('settings', {
  key: text().primaryKey(),
  value: text().notNull(),
  updated_at: integer().notNull(),
});

export const pushSubscriptions = sqliteTable('push_subscriptions', {
  endpoint: text().primaryKey(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  created_at: integer().notNull(),
});
