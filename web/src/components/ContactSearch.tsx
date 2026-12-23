import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface ContactSearchProps {
  query: string;
  onQueryChange: (query: string) => void;
}

export function ContactSearch({ query, onQueryChange }: ContactSearchProps) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        type="search"
        placeholder="Search by name or number"
        aria-label="Search by name or number"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        className="h-10 rounded-full border-transparent bg-group pr-4 pl-10 dark:bg-group [&::-webkit-search-cancel-button]:opacity-60 [&::-webkit-search-cancel-button]:grayscale"
      />
    </div>
  );
}
