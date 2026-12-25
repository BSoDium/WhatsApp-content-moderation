import { useRef, type ReactNode } from 'react';
import { useGlideSize } from '@/lib/useGlideSize';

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
  useGlideSize(ref, 'height', phase, onSettled);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
