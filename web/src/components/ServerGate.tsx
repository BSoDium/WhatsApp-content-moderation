import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ServerUnreachable } from '@/components/ServerUnreachable';
import { isTailnetHost } from '@/lib/serverReachability';
import { useServerReachability } from '@/lib/useServerReachability';

const FADE = { duration: 0.25 };

/**
 * Covers the app with an explanation while the server can't be reached. An app
 * that had loaded stays mounted underneath, so unsaved edits survive; one that
 * never did is mounted afresh once the server answers, because some of its data
 * is only fetched on mount.
 */
export function ServerGate({ children }: { children: ReactNode }) {
  const { problem, reached, retry } = useServerReachability();

  return (
    <>
      {(reached || !problem) && <div inert={problem !== null}>{children}</div>}
      <AnimatePresence>
        {problem && (
          // Above every overlay and clickable even when an open dialog has turned pointer events off for the page.
          <motion.div key="unreachable" data-glass-skip="" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FADE} className="pointer-events-auto fixed inset-0 z-[60] bg-background text-foreground">
            <ServerUnreachable reason={problem} onTailnet={isTailnetHost(window.location.hostname)} onRetry={retry} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
