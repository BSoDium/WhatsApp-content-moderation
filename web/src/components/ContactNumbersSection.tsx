import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { chatUrl, haveSameName, mergeCandidates, numberLabel, numbersOf } from '@/lib/contact';
import type { Contact } from '@/lib/types';
import { MergeMenu } from './MergeMenu';
import { PillButton } from './PillButton';
import { SettingRow } from './SettingRow';

interface ContactNumbersSectionProps {
  contact: Contact;
  contacts: Contact[];
  onMerge: (otherContactId: string) => Promise<boolean>;
  onSeparate: (number: string) => Promise<boolean>;
}

function describe(contact: Contact, candidates: Contact[]): string {
  if (numbersOf(contact).length > 1) return 'Moderated as one person. Warnings go to the number that caused them, and a block covers every number.';
  if (candidates.some((other) => haveSameName(contact, other))) return `Another contact is also called ${contact.name}. If it’s the same person, you can merge them.`;
  return 'If this person writes from another number too, you can merge the two.';
}

/** The numbers of one person, and the ways to add one or take one out. */
export function ContactNumbersSection({ contact, contacts, onMerge, onSeparate }: ContactNumbersSectionProps) {
  const [pending, setPending] = useState(false);
  const candidates = mergeCandidates(contact, contacts);
  const numbers = numbersOf(contact);

  async function run(action: () => Promise<boolean>): Promise<void> {
    setPending(true);
    try {
      await action();
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-label="Numbers" className="rounded-xl border border-border bg-card px-4">
      <SettingRow
        title={numbers.length > 1 ? 'Numbers' : 'Number'}
        description={describe(contact, candidates)}
        control={<MergeMenu contact={contact} candidates={candidates} onMerge={(otherId) => void run(() => onMerge(otherId))} trigger={<PillButton disabled={pending || candidates.length === 0}>Merge with…</PillButton>} />}
      />
      <ul className="pb-2">
        {numbers.map((number) => {
          const url = chatUrl(number);
          return (
            <li key={number} className="flex min-h-11 items-center gap-3 border-t border-border">
              {url ? (
                <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${numberLabel(number)} in WhatsApp`} className="flex min-w-0 items-center gap-1.5 rounded-sm tabular-nums outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                  <span className="truncate">{numberLabel(number)}</span>
                  <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </a>
              ) : (
                <span className="truncate">{numberLabel(number)}</span>
              )}
              {number !== contact.id && (
                <PillButton aria-label={`Separate ${numberLabel(number)}`} className="ml-auto" disabled={pending} onClick={() => void run(() => onSeparate(number))}>
                  Separate
                </PillButton>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
