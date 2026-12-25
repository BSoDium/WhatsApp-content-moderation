import { asc, eq } from 'drizzle-orm';
import { getOrm } from './db.ts';
import { contactLinks } from './schema.ts';

/** The contact a number is moderated as: the one it was merged into, or itself. */
export function personOf(contactId: string): string {
  return getOrm().select({ person_id: contactLinks.person_id }).from(contactLinks).where(eq(contactLinks.contact_id, contactId)).get()?.person_id ?? contactId;
}

/** Every number merged into another contact, by the contact it was merged into. */
export function listMergedNumbers(): Map<string, string[]> {
  const merged = new Map<string, string[]>();
  for (const { contact_id, person_id } of getOrm().select().from(contactLinks).orderBy(asc(contactLinks.merged_at), asc(contactLinks.contact_id)).all()) {
    merged.set(person_id, [...(merged.get(person_id) ?? []), contact_id]);
  }
  return merged;
}

/** All the numbers of the person behind this one, starting with the contact they are moderated as. */
export function numbersOf(contactId: string): string[] {
  const personId = personOf(contactId);
  const merged = getOrm()
    .select({ contact_id: contactLinks.contact_id })
    .from(contactLinks)
    .where(eq(contactLinks.person_id, personId))
    .orderBy(asc(contactLinks.merged_at), asc(contactLinks.contact_id))
    .all();
  return [personId, ...merged.map(({ contact_id }) => contact_id)];
}
