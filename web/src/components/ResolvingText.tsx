import { useLayoutEffect, useRef, useState } from 'react';
import { scramble, shuffle } from '@/lib/scramble';

const SHUFFLE_MS = 60;
const SHUFFLE_SHARE = 0.35;
const MIN_MS = 700;
const MAX_MS = 1500;
const MS_PER_CHARACTER = 11;
// The letters about to settle, between the dim ones and the final text.
const EDGE_LENGTH = 10;

/** Text that settles out of random letters, from its start to its end. It takes its final room at once, as long as the font is monospace. */
export function ResolvingText({ text }: { text: string }) {
  const [settled, setSettled] = useState(false);
  const doneRef = useRef<HTMLSpanElement>(null);
  const edgeRef = useRef<HTMLSpanElement>(null);
  const restRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSettled(true);
      return;
    }
    const characters = Array.from(text);
    const duration = Math.min(MAX_MS, Math.max(MIN_MS, characters.length * MS_PER_CHARACTER));
    const startedAt = performance.now();
    let scrambled = scramble(text);
    let shuffledAt = startedAt;
    let frame = 0;

    function draw(now: number) {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
      if (progress === 1) {
        setSettled(true);
        return;
      }
      if (now - shuffledAt >= SHUFFLE_MS) {
        scrambled = shuffle(scrambled, SHUFFLE_SHARE);
        shuffledAt = now;
      }
      const front = Math.floor(progress * (characters.length + EDGE_LENGTH));
      const edgeStart = Math.max(0, front - EDGE_LENGTH);
      const letters = Array.from(scrambled);
      if (doneRef.current) doneRef.current.textContent = characters.slice(0, edgeStart).join('');
      if (edgeRef.current) edgeRef.current.textContent = letters.slice(edgeStart, front).join('');
      if (restRef.current) restRef.current.textContent = letters.slice(front).join('');
      frame = requestAnimationFrame(draw);
    }

    draw(startedAt);
    return () => cancelAnimationFrame(frame);
  }, [text]);

  if (settled) return text;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        <span ref={doneRef} />
        <span ref={edgeRef} className="opacity-70" />
        <span ref={restRef} className="opacity-35" />
      </span>
    </>
  );
}
