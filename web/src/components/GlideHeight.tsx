import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

const DURATION_MS = 380;
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

interface GlideHeightProps {
  // The height glides when this changes; anything else resizes at once.
  phase: string;
  onSettled?: () => void;
  className?: string;
  children: ReactNode;
}

/** Glides between the heights of two contents that replace each other, so that whatever is below slides instead of jumping. */
export function GlideHeight({ phase, onSettled, className, children }: GlideHeightProps) {
  const ref = useRef<HTMLDivElement>(null);
  const shownHeight = useRef<number | null>(null);
  const settled = useRef(onSettled);

  useLayoutEffect(() => {
    settled.current = onSettled;
  });

  // Observed rather than read on change: by then the old content is gone. Midway through a glide this holds the height on screen, so a new one starts there.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => (shownHeight.current = element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = ref.current;
    const from = shownHeight.current;
    if (!element || from === null) return;
    const to = element.offsetHeight;
    if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      settled.current?.();
      return;
    }
    const glide = element.animate({ height: [`${from}px`, `${to}px`], overflow: ['clip', 'clip'] }, { duration: DURATION_MS, easing: EASING });
    glide.onfinish = () => settled.current?.();
    return () => glide.cancel();
  }, [phase]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
