import { useEffect, useRef, useState, type UIEvent } from 'react';
import { Command } from 'cmdk';
import { Plus } from 'lucide-react';
import { ANY_MODEL, parseModelNames } from '@/lib/modelChain';
import { isKnown, isUnsuited, noteOn } from '@/lib/modelGuide';
import type { ModelList } from '@/lib/useInstalledModels';
import { cn } from '@/lib/utils';
import { FieldNote } from './FieldNote';
import { SearchField } from './SearchField';

const TOUCH_QUERY = '(pointer: coarse)';
// Drawing hundreds of rows at once would hold up the opening, so more are added as the end comes near.
const ROWS_PER_STEP = 40;
const LOAD_AHEAD_PX = 400;
const ROW = 'flex min-h-11 items-center gap-3 rounded-xl px-3 py-1.5 select-none pointer-coarse:min-h-12 pointer-fine:data-[selected=true]:bg-foreground/8';
const MARK = 'flex size-6 shrink-0 items-center justify-center rounded-full';

interface ModelChoicesProps {
  // In the order they are asked.
  chosen: string[];
  list: ModelList;
  saveFailed: boolean;
  onAdd: (names: string[]) => void;
  onRemove: (name: string) => void;
}

/** Every model the service offers, each added or taken out with a press. It also takes names the service doesn't list: some, such as FreeLLMAPI's "auto:smart", still work. */
export function ModelChoices({ chosen, list, saveFailed, onAdd, onRemove }: ModelChoicesProps) {
  const [search, setSearch] = useState('');
  const [rowLimit, setRowLimit] = useState(ROWS_PER_STEP);
  // Grows only, so that a model taken out can be put back, and no row moves under the finger.
  const [seen, setSeen] = useState(chosen);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const listed = (list.models ?? []).map(({ name }) => name);
  const unlisted = seen.filter((name) => !listed.includes(name));
  const offersAny = listed.includes(ANY_MODEL);
  const names = [...(offersAny ? [ANY_MODEL] : []), ...unlisted, ...listed.filter((name) => name !== ANY_MODEL).sort((a, b) => usefulness(a) - usefulness(b))];

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = names.filter((name) => words.every((word) => `${name} ${titleOf(name, offersAny)}`.toLowerCase().includes(word)));
  const typed = parseModelNames(search).filter((name) => !names.includes(name));
  const mustType = list.models === null && !list.loading;

  // On a touch screen, focus on the search field would bring up the keyboard over the list. Without a list, typing is all there is to do.
  useEffect(() => {
    const wantsKeyboard = mustType || !window.matchMedia(TOUCH_QUERY).matches;
    (wantsKeyboard ? rootRef.current?.querySelector('input') : rootRef.current)?.focus();
  }, [mustType]);

  // Once the new results are drawn, cmdk still scrolls to the row that was highlighted before them, so this waits for it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => listRef.current?.scrollTo({ top: 0 }));
    return () => cancelAnimationFrame(frame);
  }, [search]);

  function searchFor(next: string): void {
    setSearch(next);
    setRowLimit(ROWS_PER_STEP);
  }

  function addTyped(): void {
    setSeen([...seen, ...typed.filter((name) => !seen.includes(name))]);
    onAdd(typed);
    setSearch('');
  }

  function drawAhead({ currentTarget }: UIEvent<HTMLElement>): void {
    if (rowLimit < matches.length && currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < LOAD_AHEAD_PX) setRowLimit(rowLimit + ROWS_PER_STEP);
  }

  return (
    <Command ref={rootRef} label="Models" shouldFilter={false} className="flex min-h-0 flex-1 flex-col text-sm outline-none">
      <div className="p-3 pb-2">
        {/* `asChild` hands the field what ties it to the highlighted row for a screen reader. */}
        <Command.Input asChild value={search} onValueChange={searchFor}>
          <SearchField label="Search or type a name" value={search} onValueChange={searchFor} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Command.Input>
      </div>
      {list.models === null && (
        <p role="status" className="px-6 pt-1 pb-2 text-muted-foreground">
          {list.loading ? 'Getting the list…' : "Couldn't get this service's list. Type a model's name instead."}
        </p>
      )}
      <Command.List label="Models" ref={listRef} onScroll={drawAhead} className="min-h-0 flex-1 scroll-py-2 overflow-y-auto overscroll-contain px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {matches.slice(0, rowLimit).map((name) => {
          const place = chosen.indexOf(name) + 1;
          const title = titleOf(name, offersAny);
          const note = title === name ? noteOn(name) : `${name}: the service picks. Works best last.`;
          return (
            <Command.Item key={name} value={name} className={ROW} onSelect={() => (place > 0 ? onRemove(name) : onAdd([name]))}>
              <span className="min-w-0 flex-1 wrap-anywhere">
                <span className="font-medium">{title}</span>
                {note && <span className="block text-xs text-foreground/70">{note}</span>}
              </span>
              <ChosenMark place={place} />
            </Command.Item>
          );
        })}
        {typed.length > 0 && (
          <Command.Item value={`add ${search}`} className={ROW} onSelect={addTyped}>
            <span className="min-w-0 flex-1 wrap-anywhere">
              <span className="font-medium">Add “{typed.join('”, “')}”</span>
              {list.models && <span className="block text-xs text-foreground/70">Not on this service's list</span>}
            </span>
            <ChosenMark place={0} />
          </Command.Item>
        )}
      </Command.List>
      {saveFailed && (
        <div className="border-t px-6 py-3">
          <FieldNote tone="error">Not saved. Try again.</FieldNote>
        </div>
      )}
    </Command>
  );
}

/** Models the app can say something good about come first, those that can't judge a message last. Sorting keeps the service's order otherwise. */
function usefulness(name: string): number {
  if (isUnsuited(name)) return 2;
  return isKnown(name) ? 0 : 1;
}

function titleOf(name: string, offersAny: boolean): string {
  return offersAny && name === ANY_MODEL ? 'Any other model' : name;
}

function ChosenMark({ place }: { place: number }) {
  return (
    <span className={cn(MARK, place > 0 ? 'bg-foreground text-xs font-semibold text-background tabular-nums' : 'bg-foreground/8')}>
      {place > 0 ? (
        <>
          <span className="sr-only">Number </span>
          {place}
          <span className="sr-only"> in your list</span>
        </>
      ) : (
        <>
          <Plus className="size-3.5 stroke-[2.8]" aria-hidden="true" />
          <span className="sr-only">Not in your list</span>
        </>
      )}
    </span>
  );
}
