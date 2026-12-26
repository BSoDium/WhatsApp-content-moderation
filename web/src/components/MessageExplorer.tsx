import { useState } from 'react';
import { Loader2, SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { FeedbackActions } from './FeedbackButtons';
import { ActivityRow } from './ActivityRow';
import { ActivityRowSkeletons } from './ActivityRowSkeletons';
import { ACTION_FILTER_OPTIONS, actionMeta } from '@/lib/activity';
import { WIDE_HEADER } from '@/lib/activityLayout';
import type { AuditLogEntry, Contact } from '@/lib/types';

const ALL_CONTACTS = 'all';
const ALL_ACTIONS = 'all';
const COLUMN_COUNT = 5;
// The kit's greys are made for the page's own background, and fade into this one.
const TABLE_SURFACE = 'bg-group [--muted-foreground:var(--group-muted-foreground)] [--muted:var(--group-selected)] [--secondary:var(--group-selected)]';

interface MessageExplorerProps extends FeedbackActions {
  contacts: Contact[];
  entries: AuditLogEntry[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  contactId: string;
  onContactIdChange: (contactId: string) => void;
  action: string;
  onActionChange: (action: string) => void;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onLoadMore: () => void;
}

export function MessageExplorer({
  contacts,
  entries,
  loading,
  loadingMore,
  hasMore,
  contactId,
  onContactIdChange,
  action,
  onActionChange,
  searchInput,
  onSearchInputChange,
  onLoadMore,
  onGiveFeedback,
  onRemoveFeedback,
}: MessageExplorerProps) {
  const [contactMenuOpen, setContactMenuOpen] = useState(false);
  const contactName = contactId ? (contacts.find((contact) => contact.id === contactId)?.name ?? contactId) : 'All contacts';

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Select value={contactId || ALL_CONTACTS} onOpenChange={setContactMenuOpen} onValueChange={(value) => onContactIdChange(value === ALL_CONTACTS ? '' : value)}>
          <SelectTrigger aria-label="Filter by contact" className="w-full sm:w-auto sm:min-w-36">
            <SelectValue>{contactName}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_CONTACTS}>All contacts</SelectItem>
            {/* A closed menu still renders its items, which for thousands of contacts delays the whole page. */}
            {contactMenuOpen &&
              contacts.map((contact) => (
                <SelectItem key={contact.id} value={contact.id}>
                  {contact.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>

        <Select value={action || ALL_ACTIONS} onValueChange={(value) => onActionChange(value === ALL_ACTIONS ? '' : value)}>
          <SelectTrigger aria-label="Filter by action" className="w-full sm:w-auto sm:min-w-32">
            <SelectValue placeholder="All actions" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_ACTIONS}>All actions</SelectItem>
            {ACTION_FILTER_OPTIONS.map((value) => (
              <SelectItem key={value} value={value}>
                {actionMeta(value).label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          type="search"
          placeholder="Search message text…"
          value={searchInput}
          onChange={(event) => onSearchInputChange(event.target.value)}
          className="col-span-2 sm:min-w-40 sm:flex-1"
          aria-label="Search message text"
        />
      </div>

      <div className={cn('@container overflow-hidden rounded-2xl', TABLE_SURFACE)}>
        {/* table-fixed with explicit column widths: in auto layout, long unwrapped cells force the table wider than its container instead of wrapping. */}
        <Table className="table-fixed" aria-label="Messages" aria-busy={loading}>
          <TableHeader className={WIDE_HEADER}>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-38 px-4">When</TableHead>
              <TableHead className="w-36 px-4">Contact</TableHead>
              <TableHead className="w-42 px-4">Action</TableHead>
              <TableHead className="w-44 px-4">Judged by</TableHead>
              <TableHead className="px-4">Message</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <ActivityRowSkeletons />}

            {!loading && entries.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLUMN_COUNT} className="px-4 py-10 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <SearchX className="size-5" aria-hidden="true" />
                    <span>No activity matches these filters.</span>
                  </div>
                </TableCell>
              </TableRow>
            )}

            {!loading && entries.map((entry) => <ActivityRow key={entry.id} entry={entry} onGiveFeedback={onGiveFeedback} onRemoveFeedback={onRemoveFeedback} />)}
          </TableBody>
        </Table>
      </div>

      {hasMore && (
        <Button variant="outline" size="sm" onClick={onLoadMore} disabled={loadingMore || loading} className="self-center">
          {loadingMore && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          Load more
        </Button>
      )}
    </div>
  );
}
