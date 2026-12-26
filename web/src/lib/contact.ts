import { formatTimeLeft } from './duration';
import type { BlockState, Contact, RosterEntry } from './types';

// A small fixed palette, not a full HSL wheel, so colors stay legible against both light and dark surfaces without per-theme tuning.
const AVATAR_COLORS = ['#1d7874', '#c65102', '#5b3a9e', '#0f6e94', '#a8325e', '#2f7a3f', '#8a5a00', '#3f51b5'];

export function colorFor(contactId: string): string {
  let hash = 0;
  for (let i = 0; i < contactId.length; i++) hash = (hash * 31 + contactId.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function initialsFor(name: string): string {
  // Digits only, not name.slice(1, 3) — a short country code like "+1 555…" would otherwise slice into the space after it.
  if (name.startsWith('+')) return name.replace(/\D/g, '').slice(0, 2);
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

const RELATIVE_TIME_FORMAT = new Intl.RelativeTimeFormat('en', { numeric: 'always' });
const COMPACT_TIME_FORMAT = new Intl.RelativeTimeFormat('en', { numeric: 'always', style: 'narrow' });
const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

const NO_INTERACTIONS = 'No interactions yet';

function timeAgo(ms: number, format: Intl.RelativeTimeFormat): string {
  const diff = Date.now() - ms;
  for (const [unit, unitMs] of RELATIVE_UNITS) {
    const count = Math.floor(diff / unitMs);
    if (count >= 1) return format.format(-count, unit);
  }
  return 'just now';
}

export function relativeTime(ms: number | null): string {
  return ms ? `Last interaction ${timeAgo(ms, RELATIVE_TIME_FORMAT)}` : NO_INTERACTIONS;
}

// For rows, where the wording would repeat down the whole list.
export function compactRelativeTime(ms: number | null): string {
  return ms ? timeAgo(ms, COMPACT_TIME_FORMAT) : NO_INTERACTIONS;
}

export function timeUntil(ms: number): string {
  return formatTimeLeft(ms - Date.now());
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function numbersOf(contact: Contact): string[] {
  return contact.numbers ?? [contact.id];
}

// A JID never contains the '+' a user naturally types, so numbers match on digits-only strings instead of substring.
export function matchesQuery(contact: Contact, query: string): boolean {
  if (!query) return true;
  if (contact.name.toLowerCase().includes(query)) return true;
  return matchingNumber(contact, query) !== undefined;
}

export function matchingNumber(contact: Contact, query: string): string | undefined {
  const digits = digitsOnly(query);
  return digits === '' ? undefined : numbersOf(contact).find((number) => number.split('@')[0].includes(digits));
}

const PHONE_JID_SUFFIX = '@s.whatsapp.net';

// WhatsApp only links to a chat by phone number. A contact known by their private `@lid` id alone has none to link to.
export function chatUrl(contactId: string): string | null {
  return contactId.endsWith(PHONE_JID_SUFFIX) ? `https://wa.me/${contactId.slice(0, -PHONE_JID_SUFFIX.length)}` : null;
}

export function numberLabel(contactId: string): string {
  return contactId.endsWith(PHONE_JID_SUFFIX) ? `+${contactId.slice(0, -PHONE_JID_SUFFIX.length)}` : 'Hidden number';
}

function comparableName(name: string): string {
  return name.trim().toLowerCase();
}

export function haveSameName(a: Contact, b: Contact): boolean {
  return comparableName(a.name) === comparableName(b.name);
}

/** Tells which contacts have a namesake, looking through them all only once. */
export function namesakeFinder(contacts: Contact[]): (contact: Contact) => boolean {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const { name } of contacts) {
    const comparable = comparableName(name);
    if (seen.has(comparable)) shared.add(comparable);
    seen.add(comparable);
  }
  return (contact) => shared.has(comparableName(contact.name));
}

/** The contacts this one can be merged with, those of the same name first. */
export function mergeCandidates(contact: Contact, contacts: Contact[]): Contact[] {
  return contacts
    .filter((other) => other.id !== contact.id && !other.isSelf)
    .sort((a, b) => Number(haveSameName(contact, b)) - Number(haveSameName(contact, a)) || (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0) || a.name.localeCompare(b.name));
}

// Strikes and a block outlive the roster row, so a contact switched off after being blocked is only described by the contacts feed.
export function moderationState(contact: Contact, entry: RosterEntry | undefined): { strikeCount: number; block: BlockState | null } {
  return {
    strikeCount: entry?.strikeCount ?? contact.strikeCount ?? 0,
    block: entry ? entry.block : (contact.block ?? null),
  };
}
