import { useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { ActionBadge } from './ActionBadge';
import { ClassifierTraceSheet } from './ClassifierTraceSheet';
import { ModelSourceLabel } from './ModelSourceLabel';
import { FeedbackButtons, type FeedbackActions } from './FeedbackButtons';
import { formatCategory, formatTimestamp } from '@/lib/activity';
import { useExpandableText } from '@/lib/useExpandableText';
import { useIsTruncated } from '@/lib/useIsTruncated';
import type { AuditLogEntry } from '@/lib/types';

// Keyed to the table's own width, not the viewport: the sheet is resizable, so a wide screen can still host a narrow table.
export const WIDE_COLUMNS_SHOWN = '@[44rem]:table-cell';
export const WIDE_COLUMNS_HIDDEN = '@[44rem]:hidden';

const WIDE_FLEX = '@[44rem]:flex';
const WIDE_BLOCK = '@[44rem]:block';

interface AnchoredCellProps {
  // The cell's height before the row expanded. The content stays centered in that, so it holds still while the row grows.
  height: number | null;
  className?: string;
  title?: string;
  children: ReactNode;
}

function AnchoredCell({ height, className, title, children }: AnchoredCellProps) {
  return (
    <TableCell className={cn('overflow-hidden px-4', height !== null && 'py-0 align-top', className)} title={title}>
      <div className="flex items-center" style={{ height: height ?? undefined }}>
        <div className="min-w-0">{children}</div>
      </div>
    </TableCell>
  );
}

export function ActivityRow({ entry, ...feedbackActions }: FeedbackActions & { entry: AuditLogEntry }) {
  const cellRef = useRef<HTMLTableCellElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [collapsedHeight, setCollapsedHeight] = useState(0);
  const { expanded, clipped, toggle } = useExpandableText(contentRef);
  const truncated = useIsTruncated(contentRef, clipped);
  const anchorHeight = clipped ? null : collapsedHeight;

  function handleToggle() {
    // The cell, not the row, whose height also counts the border.
    if (clipped) setCollapsedHeight(cellRef.current?.clientHeight ?? 0);
    toggle();
  }

  return (
    <TableRow>
      <AnchoredCell height={anchorHeight} className={cn('hidden text-xs text-muted-foreground', WIDE_COLUMNS_SHOWN)} title={formatTimestamp(entry.createdAt)}>
        <div className="truncate">{formatTimestamp(entry.createdAt)}</div>
      </AnchoredCell>
      <AnchoredCell height={anchorHeight} className={cn('hidden', WIDE_COLUMNS_SHOWN)} title={entry.contactName}>
        <div className="truncate">{entry.contactName}</div>
      </AnchoredCell>
      <AnchoredCell height={anchorHeight}>
        <ActionBadge action={entry.action} flagged={entry.flagged} undo={entry.feedback?.undo} />
        {entry.judgedBy && <ModelSourceLabel source={entry.judgedBy} className="mt-1.5" />}
        {/* A narrow table has no room for these beside the message. */}
        <div className={cn('mt-1.5 -ml-1.5 flex gap-1 empty:hidden pointer-coarse:gap-4', WIDE_COLUMNS_HIDDEN)}>
          <FeedbackButtons entry={entry} {...feedbackActions} />
          <ClassifierTraceSheet entry={entry} />
        </div>
      </AnchoredCell>
      <TableCell ref={cellRef} className="min-w-0 overflow-hidden px-4 whitespace-normal">
        <div ref={contentRef} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p data-truncatable className={cn('text-xs text-muted-foreground', WIDE_COLUMNS_HIDDEN, clipped ? 'truncate' : 'overflow-hidden')}>
              {entry.contactName} · {formatTimestamp(entry.createdAt)}
            </p>
            <p data-truncatable className={cn('break-words', clipped ? 'line-clamp-2' : 'overflow-hidden whitespace-pre-line')}>
              {entry.message}
            </p>
            {entry.reason && (
              <p data-truncatable className={cn('mt-0.5 text-xs text-muted-foreground', clipped ? 'truncate' : 'overflow-hidden')} title={clipped ? entry.reason : undefined}>
                {entry.category && entry.category !== 'none' ? `${formatCategory(entry.category)} — ` : ''}
                {entry.reason}
              </p>
            )}
            {entry.error && (
              <p data-truncatable className={cn('mt-0.5 text-xs text-destructive', clipped ? 'truncate' : 'overflow-hidden')}>
                {entry.error}
              </p>
            )}
          </div>
          <ClassifierTraceSheet entry={entry} className={cn('-my-0.5 -mr-1 hidden', WIDE_FLEX)} />
          <FeedbackButtons entry={entry} className={cn('-my-0.5 hidden shrink-0', WIDE_FLEX)} {...feedbackActions} />
          {(truncated || !clipped) ? (
            <Button
              variant="ghost"
              size="icon-sm"
              className="-my-0.5 -mr-2 shrink-0 text-muted-foreground"
              aria-expanded={expanded}
              aria-label={expanded ? 'Show less' : 'Show full message'}
              onClick={handleToggle}
            >
              <ChevronDown className={cn('transition-transform duration-350', expanded && 'rotate-180')} aria-hidden="true" />
            </Button>
          ) : (
            // Holds the chevron's place, so the thumbs line up from row to row.
            <span className={cn('-mr-2 hidden w-7 shrink-0', WIDE_BLOCK)} />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
