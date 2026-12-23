import { reportConnectionTrouble } from './serverReachability';

const TOPICS = ['contacts', 'roster', 'settings', 'policy', 'audit-log'] as const;
const REOPEN_DELAY_MS = 5000;
// EventSource.CLOSED, spelled out because the demo and Storybook replace the global with a stub.
const CLOSED = 2;

interface ControlEventHandlers {
  onTopic: (topic: string) => void;
  onLiveChange?: (live: boolean) => void;
}

/**
 * Subscribes to the server's change feed until the returned function is called.
 * After a drop, every topic is announced once, since the changes made meanwhile
 * were missed. A browser retries a lost connection by itself but gives up for
 * good on an error status, which is what a proxy sends while the app restarts,
 * so that case is reopened here.
 */
export function subscribeControlEvents({ onTopic, onLiveChange }: ControlEventHandlers): () => void {
  let source: EventSource;
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let dropped = false;

  function open() {
    source = new EventSource('/api/events');
    source.onopen = () => {
      onLiveChange?.(true);
      if (dropped) TOPICS.forEach((topic) => onTopic(topic));
      dropped = false;
    };
    source.onmessage = (event) => onTopic(event.data);
    source.onerror = () => {
      dropped = true;
      onLiveChange?.(false);
      reportConnectionTrouble();
      if (source.readyState === CLOSED) reopenTimer = setTimeout(open, REOPEN_DELAY_MS);
    };
  }

  open();
  return () => {
    clearTimeout(reopenTimer);
    source.close();
  };
}
