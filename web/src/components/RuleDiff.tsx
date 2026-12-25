import { cn } from '@/lib/utils';

interface RuleDiffProps {
  saved: string;
  suggested: string;
}

const LINE_STYLES = {
  added: 'bg-green-500/15',
  removed: 'bg-red-500/12 text-muted-foreground line-through',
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

/** What the suggestion changes in the saved rule. Lines that stay are only counted: a policy can be long, and a phone would hide the change below them. */
export function RuleDiff({ saved, suggested }: RuleDiffProps) {
  const savedLines = linesOf(saved);
  const suggestedLines = linesOf(suggested);
  const added = [...suggestedLines].filter((line) => !savedLines.has(line));
  const removed = [...savedLines].filter((line) => !suggestedLines.has(line));
  const kept = savedLines.size - removed.length;

  return (
    <div className="overflow-hidden rounded-xl bg-background text-sm leading-relaxed">
      <ul className="font-mono">
        {removed.map((line) => (
          <Line key={line} text={line} change="removed" />
        ))}
        {added.map((line) => (
          <Line key={line} text={line} change="added" />
        ))}
      </ul>
      {kept > 0 && (
        <p className="px-3 py-1.5 text-muted-foreground">
          {kept} {kept === 1 ? 'line' : 'lines'} of your rule unchanged
        </p>
      )}
    </div>
  );
}
