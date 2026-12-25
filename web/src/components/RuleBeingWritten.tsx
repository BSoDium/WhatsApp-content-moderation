import { useLayoutEffect, useRef } from 'react';
import { scramble, shuffle } from '@/lib/scramble';
import { RuleLine } from './RuleLine';

// About as long as a rule usually is, so that the box hardly changes when the real one arrives.
const SHAPE = 'Flag a message when the contact keeps asking me to answer, call back or send money right now, in any wording.';
const SHUFFLE_MS = 80;
const SHUFFLE_SHARE = 0.25;

/** Random letters where the rule will be while the model writes it, with a light passing over them. `ResolvingText` then settles them into the rule. */
export function RuleBeingWritten() {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.textContent = scramble(SHAPE);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => (element.textContent = shuffle(element.textContent ?? '', SHUFFLE_SHARE)), SHUFFLE_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div aria-hidden="true" className="overflow-hidden rounded-xl border border-border bg-background py-1">
      <RuleLine change="added">
        <span
          ref={ref}
          className="block animate-[sweep-light_2.2s_linear_infinite] mask-[linear-gradient(100deg,rgb(0_0_0/0.3)_35%,black_50%,rgb(0_0_0/0.3)_65%)] mask-size-[300%_100%] select-none motion-reduce:animate-none motion-reduce:mask-none motion-reduce:opacity-35"
        />
      </RuleLine>
    </div>
  );
}
