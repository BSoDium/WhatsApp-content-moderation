import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { haveSameName, matchesQuery, numberLabel, numbersOf } from '@/lib/contact';
import { FLOATING_SURFACE } from '@/lib/floatingCard';
import type { Contact } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ContactAvatar } from './ContactAvatar';
import { SearchField } from './SearchField';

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
const TOUCH_QUERY = '(pointer: coarse)';
const STEP_IN = 'flex min-h-0 flex-1 animate-in flex-col fade-in-0 duration-200 motion-reduce:animate-none';

function describeNumbers(contact: Contact): string {
  const [first, ...others] = numbersOf(contact);
  return others.length > 0 ? `${numberLabel(first)} and ${others.length} more` : numberLabel(first);
}

/** Picks the contact that is the same person, then says what merging does before doing it. */
export function MergeMenu({ contact, candidates, trigger, onMerge }: MergeMenuProps) {
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      {/* One height for every step and search, or it would shrink and switch sides of its button while in use. */}
      <PopoverContent
        ref={contentRef}
        align="end"
        collisionPadding={16}
        aria-label={`Merge ${contact.name} with another contact`}
        className={cn('h-96 max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl p-0', FLOATING_SURFACE)}
        // On a touch screen, focus on the search field would bring up the keyboard over the list.
        onOpenAutoFocus={(event) => {
          if (!window.matchMedia(TOUCH_QUERY).matches) return;
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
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

  if (chosen) return <MergeSummary key="summary" contact={contact} chosen={chosen} onBack={() => setChosen(null)} onMerge={() => onMerge(chosen.id)} />;

  const matches = candidates.filter((candidate) => matchesQuery(candidate, query.trim().toLowerCase()));
  return (
    <div key="search" className={STEP_IN}>
      <div className="flex flex-col gap-2.5 p-3 pb-2">
        <PopoverTitle className="px-1">Merge with</PopoverTitle>
        <SearchField label="Search by name or number" value={query} onValueChange={setQuery} />
      </div>
      {matches.length === 0 ? (
        <p role="status" className="flex flex-1 items-center justify-center px-4 pb-12 text-center text-muted-foreground">
          No contact matches.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
          {matches.slice(0, MAX_SHOWN).map((candidate) => (
            <li key={candidate.id}>
              <Button variant="ghost" className="h-13 w-full justify-start gap-3 rounded-lg px-2 font-normal" onClick={() => setChosen(candidate)}>
                <ContactAvatar contact={candidate} />
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium">{candidate.name}</span>
                  <span className="block truncate text-xs text-muted-foreground tabular-nums">{describeNumbers(candidate)}</span>
                </span>
                {haveSameName(contact, candidate) && <span className="shrink-0 text-xs text-muted-foreground">Same name</span>}
              </Button>
            </li>
          ))}
          {matches.length > MAX_SHOWN && <li className="px-2 py-3 text-center text-xs text-muted-foreground">{matches.length - MAX_SHOWN} more. Search to find them.</li>}
        </ul>
      )}
    </div>
  );
}

const CONSEQUENCES = [
  { what: 'History and strikes', becomes: 'Added together' },
  { what: 'Blocks', becomes: 'Cover both' },
  { what: 'Name and settings', becomes: 'This contact’s' },
];

function MergeSummary({ contact, chosen, onBack, onMerge }: { contact: Contact; chosen: Contact; onBack: () => void; onMerge: () => void }) {
  return (
    <div className={cn(STEP_IN, 'gap-4 overflow-y-auto p-4')}>
      <div className="my-auto flex flex-col items-center gap-3 text-center">
        <div className="flex -space-x-2.5" aria-hidden="true">
          <ContactAvatar contact={contact} size="lg" className="z-10 ring-3 ring-popover dark:ring-group-selected" />
          <ContactAvatar contact={chosen} size="lg" />
        </div>
        <div className="flex w-full flex-col gap-1">
          <PopoverTitle className="line-clamp-3 text-base font-semibold text-balance wrap-anywhere">
            {haveSameName(contact, chosen) ? `Merge both ${contact.name} contacts?` : `Merge ${chosen.name} into ${contact.name}?`}
          </PopoverTitle>
          <p className="text-xs text-balance text-muted-foreground tabular-nums">
            {describeNumbers(contact)} + {describeNumbers(chosen)}
          </p>
        </div>
      </div>
      <div>
        <dl className="divide-y divide-border rounded-xl bg-foreground/5 px-3">
          {CONSEQUENCES.map(({ what, becomes }) => (
            <div key={what} className="flex min-h-10 items-center justify-between gap-3">
              <dt>{what}</dt>
              <dd className="text-right text-muted-foreground">{becomes}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-center text-xs text-muted-foreground">You can separate them later.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" className="h-9 rounded-full bg-foreground/8 font-semibold hover:bg-foreground/12 dark:hover:bg-foreground/12" onClick={onBack}>
          Back
        </Button>
        <Button autoFocus className="h-9 rounded-full font-semibold" onClick={onMerge}>
          Merge
        </Button>
      </div>
    </div>
  );
}
