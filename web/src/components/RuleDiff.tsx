import { useRef } from 'react';
import { cn } from '@/lib/utils';
import { useExpandableText } from '@/lib/useExpandableText';
import { useIsTruncated } from '@/lib/useIsTruncated';
import { PillButton } from './PillButton';

interface RuleDiffProps {
  saved: string;
  suggested: string;
}

const LINE_STYLES = {
  added: 'bg-green-500/15',
  removed: 'bg-red-500/12 line-through decoration-foreground/40',
};

function linesOf(rule: string): Set<string> {
  return new Set(
    rule
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== ''),
  );
}

function Line({ text, change }: { text: string; change: keyof typeof LINE_STYLES }) {
  return (
    <li className={cn('px-3 py-1 wrap-break-word', LINE_STYLES[change])}>
      <span className="sr-only">{change === 'added' ? 'Added: ' : 'Removed: '}</span>
      {text}
    </li>
  );
}

function countLines(count: number): string {
  return `${count} ${count === 1 ? 'line' : 'lines'}`;
}

function footnote({ added, removed, kept, truncated }: { added: number; removed: number; kept: number; truncated: boolean }): string {
  if (added + removed === 0) return 'The same lines as your saved rule';
  if (truncated) return removed === 0 ? `${countLines(added)} added` : `${countLines(removed)} removed, ${added} added`;
  return kept > 0 ? `${countLines(kept)} of your rule unchanged` : '';
}

/** What the suggestion changes in the saved rule. Lines that stay are only counted: a policy can be long, and a phone would hide the change below them. */
export function RuleDiff({ saved, suggested }: RuleDiffProps) {
  const savedLines = linesOf(saved);
  const suggestedLines = linesOf(suggested);
  const added = [...suggestedLines].filter((line) => !savedLines.has(line));
  const removed = [...savedLines].filter((line) => !suggestedLines.has(line));
  const kept = savedLines.size - removed.length;

  const rootRef = useRef<HTMLDivElement>(null);
  const { expanded, clipped, toggle } = useExpandableText(rootRef);
  const truncated = useIsTruncated(rootRef, clipped);
  const note = footnote({ added: added.length, removed: removed.length, kept, truncated });

  return (
    <div ref={rootRef} className="overflow-hidden rounded-xl border border-border bg-background text-sm leading-relaxed">
      {added.length + removed.length > 0 && (
        <ul data-truncatable="" aria-label="Changes to your rule" className={cn('overflow-hidden font-mono', clipped && 'max-h-80')}>
          {removed.map((line) => (
            <Line key={line} text={line} change="removed" />
          ))}
          {added.map((line) => (
            <Line key={line} text={line} change="added" />
          ))}
        </ul>
      )}
      {note && (
        <div className="flex items-center justify-between gap-4 px-3 py-1.5">
          <p className="text-muted-foreground">{note}</p>
          {truncated && (
            <PillButton aria-expanded={expanded} onClick={toggle}>
              {expanded ? 'Show less' : 'Show all changes'}
            </PillButton>
          )}
        </div>
      )}
    </div>
  );
}
