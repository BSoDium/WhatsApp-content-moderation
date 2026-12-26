import { strikesLeft, strikeText, type StrikeCount } from '@/lib/strikes';
import { cn } from '@/lib/utils';
import { StrikeDial } from './StrikeDial';

interface StrikeStatusProps {
  strikes: StrikeCount;
  // Whether reaching the limit blocks the contact.
  blocks: boolean;
}

/** A contact's strikes in a list row. */
export function StrikeStatus({ strikes, blocks }: StrikeStatusProps) {
  const { kind, count, limit } = strikes;
  const [amount, noun] = splitNoun(strikeText(count, limit, { limited: blocks }));
  return (
    <span className="flex h-5 items-center gap-1.5 whitespace-nowrap tabular-nums">
      {blocks && <StrikeDial count={count} limit={limit} />}
      <span className={cn(blocks && strikesLeft(strikes) === 1 && 'text-foreground')}>
        {amount} {kind === 'call' && <span className="@max-[23rem]:sr-only">call </span>}
        {noun}
      </span>
    </span>
  );
}

function splitNoun(text: string): [string, string] {
  const at = text.lastIndexOf(' ');
  return [text.slice(0, at), text.slice(at + 1)];
}
