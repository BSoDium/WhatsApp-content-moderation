import { useRef } from 'react';
import { useFindShortcut } from '@/lib/useFindShortcut';
import { SearchField } from './SearchField';

interface ContactSearchProps {
  query: string;
  onQueryChange: (query: string) => void;
  // The browser's own search would miss the contacts that aren't drawn, so its shortcut comes here.
  takesFindShortcut: boolean;
}

export function ContactSearch({ query, onQueryChange, takesFindShortcut }: ContactSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useFindShortcut(inputRef, takesFindShortcut);

  return <SearchField ref={inputRef} label="Search by name or number" aria-keyshortcuts="Meta+F Control+F" value={query} onValueChange={onQueryChange} className="bg-group dark:bg-group" />;
}
