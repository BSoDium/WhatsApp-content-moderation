import { Search, Users } from 'lucide-react';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';

interface ContactListEmptyProps {
  // What was searched for, or empty when there are no contacts at all.
  query: string;
}

/** Stands in for the whole contact list when it has nobody to show. */
export function ContactListEmpty({ query }: ContactListEmptyProps) {
  const Icon = query ? Search : Users;
  return (
    <Empty role="status" className="flex-none animate-in py-12 fade-in-0 duration-200 motion-reduce:animate-none">
      <EmptyHeader className="min-w-0 max-w-full gap-1 sm:max-w-sm">
        <EmptyMedia className="mb-3 size-14 rounded-full bg-group text-muted-foreground">
          <Icon className="size-6" aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle className="line-clamp-2 max-w-full text-lg font-semibold wrap-anywhere">{query ? `No results for “${query}”` : 'No contacts yet'}</EmptyTitle>
        <EmptyDescription>{query ? 'Try another spelling, or part of a phone number.' : 'People show up here once WhatsApp is connected.'}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
