import type { ReactNode, Ref } from 'react';
import { motion, type MotionValue } from 'motion/react';
import { GlassPill } from '@/components/GlassPill';
import { cn } from '@/lib/utils';

interface ChoiceCapsuleProps {
  ref?: Ref<HTMLDivElement>;
  disabled?: boolean;
  // Lets a list that grows out of the capsule take the place of its glass.
  glassOpacity?: MotionValue<number>;
  className?: string;
  // The button, styled with `CHOICE_CAPSULE`.
  children: ReactNode;
}

/** The glass under a button that opens a list: the same pill as the tabs and the profile menu. */
export function ChoiceCapsule({ ref, disabled, glassOpacity, className, children }: ChoiceCapsuleProps) {
  return (
    <div ref={ref} className={cn('relative inline-flex min-w-0 max-w-full', disabled && 'opacity-50', className)}>
      <motion.div aria-hidden="true" className="absolute inset-0 flex" style={{ opacity: glassOpacity }}>
        <GlassPill placement="control" className="w-full" />
      </motion.div>
      {children}
    </div>
  );
}
