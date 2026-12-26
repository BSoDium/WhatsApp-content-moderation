import { useRef } from 'react';
import { cn } from '@/lib/utils';
import { useExpandableText } from '@/lib/useExpandableText';
import { useIsTruncated } from '@/lib/useIsTruncated';
import { PillButton } from './PillButton';
import { ResolvingText } from './ResolvingText';
import { RuleLine } from './RuleLine';

interface RuleDiffProps {
  saved: string;
  suggested: string;
  // Lets the added lines settle out of the letters of `RuleBeingWritten`.
  resolving?: boolean;
}

// The sign beside a changed line would be hard to tell from a list dash.
const BULLET = /^[-*•]\s+/;

function linesOf(rule: string): Set<string> {
  return new Set(
    rule
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== ''),
  );
}

function countLines(count: number): string {
  return `${count} ${count === 1 ? 'line' : 'lines'}`;
}

function footnote({ added, removed, kept }: { added: number; removed: number; kept: number }): string {
  if (added + removed === 0) return 'The same lines as your saved rule';
  const parts = [added > 0 && `${countLines(added)} added`, removed > 0 && `${countLines(removed)} removed`, kept > 0 && `${kept} unchanged`];
  return parts.filter(Boolean).join(', ');
}

/** What the suggestion changes in the saved rule. Lines that stay are only counted: a policy can be long, and a phone would hide the change below them. */
export function RuleDiff({ saved, suggested, resolving = false }: RuleDiffProps) {
  const savedLines = linesOf(saved);
  const suggestedLines = linesOf(suggested);
  const added = [...suggestedLines].filter((line) => !savedLines.has(line));
  const removed = [...savedLines].filter((line) => !suggestedLines.has(line));
  const kept = savedLines.size - removed.length;

  const rootRef = useRef<HTMLDivElement>(null);
  const { expanded, clipped, toggle } = useExpandableText(rootRef);
  const truncated = useIsTruncated(rootRef, clipped);
  const note = footnote({ added: added.length, removed: removed.length, kept });

  return (
    <div ref={rootRef} className="overflow-hidden rounded-xl border border-border bg-background text-sm leading-relaxed">
      {added.length + removed.length > 0 && (
        <ul data-truncatable="" aria-label="Changes to your rule" className={cn('overflow-hidden py-1', clipped && 'max-h-80')}>
          {removed.map((line) => (
            <li key={line}>
              <RuleLine change="removed" className="text-muted-foreground line-through">
                {line.replace(BULLET, '')}
              </RuleLine>
            </li>
          ))}
          {added.map((line) => (
            <li key={line}>
              <RuleLine change="added">{resolving ? <ResolvingText text={line.replace(BULLET, '')} /> : line.replace(BULLET, '')}</RuleLine>
            </li>
          ))}
        </ul>
      )}
      {note && (
        <div className="flex items-center justify-between gap-4 border-t border-border px-3 py-1.5">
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
