import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { haveSameName, matchesQuery, numberLabel, numbersOf } from '@/lib/contact';
import type { Contact } from '@/lib/types';
import { ContactAvatar } from './ContactAvatar';

interface MergeMenuProps {
  contact: Contact;
  // In the order they are offered.
  candidates: Contact[];
  // The button that opens it.
  trigger: ReactNode;
  onMerge: (otherContactId: string) => void;
}

// Enough to scroll through; past that, searching is quicker.
const MAX_SHOWN = 30;

function describeNumbers(contact: Contact): string {
  const [first, ...others] = numbersOf(contact);
  return others.length > 0 ? `${numberLabel(first)} and ${others.length} more` : numberLabel(first);
}

/** Picks the contact that is the same person, then says what merging does before doing it. */
export function MergeMenu({ contact, candidates, trigger, onMerge }: MergeMenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" collisionPadding={16} aria-label={`Merge ${contact.name} with another contact`} className="w-80 max-w-[calc(100vw-2rem)] gap-2 rounded-2xl p-3">
        <MergeSteps
          contact={contact}
          candidates={candidates}
          onMerge={(otherContactId) => {
            setOpen(false);
            onMerge(otherContactId);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

// Mounted with the menu, so it always opens on an empty search.
function MergeSteps({ contact, candidates, onMerge }: Omit<MergeMenuProps, 'trigger'>) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Contact | null>(null);

  if (chosen) {
    return (
      <>
        <PopoverTitle>{haveSameName(contact, chosen) ? `Merge both ${contact.name} contacts?` : `Merge ${chosen.name} into ${contact.name}?`}</PopoverTitle>
        <p className="text-muted-foreground tabular-nums">
          {describeNumbers(contact)} + {describeNumbers(chosen)}
        </p>
        <p className="text-muted-foreground">They share one history, their strikes add up, and a block on either covers both. This contact’s name and settings are kept. You can separate them later.</p>
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setChosen(null)}>
            Back
          </Button>
          <Button size="sm" autoFocus onClick={() => onMerge(chosen.id)}>
            Merge
          </Button>
        </div>
      </>
    );
  }

  const matches = candidates.filter((candidate) => matchesQuery(candidate, query.trim().toLowerCase()));
  return (
    <>
      <PopoverTitle className="px-1">Merge with</PopoverTitle>
      <Input type="search" placeholder="Search by name or number" aria-label="Search by name or number" value={query} onChange={(event) => setQuery(event.target.value)} />
      {matches.length === 0 ? (
        <p className="px-1 py-3 text-muted-foreground">No contact matches.</p>
      ) : (
        <ul className="-mx-1 max-h-72 overflow-y-auto overscroll-contain">
          {matches.slice(0, MAX_SHOWN).map((candidate) => (
            <li key={candidate.id}>
              <Button variant="ghost" className="h-12 w-full justify-start gap-3 rounded-lg px-2 font-normal" onClick={() => setChosen(candidate)}>
                <ContactAvatar contact={candidate} />
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium">{candidate.name}</span>
                  <span className="block truncate text-xs text-muted-foreground tabular-nums">{describeNumbers(candidate)}</span>
                </span>
                {haveSameName(contact, candidate) && <span className="shrink-0 text-xs text-muted-foreground">Same name</span>}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {matches.length > MAX_SHOWN && <p className="px-1 text-xs text-muted-foreground">{matches.length - MAX_SHOWN} more. Search to find them.</p>}
    </>
  );
}
