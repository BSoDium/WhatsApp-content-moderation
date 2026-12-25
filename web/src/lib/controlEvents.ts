import { reportConnectionTrouble } from './serverReachability';

const TOPICS = ['contacts', 'roster', 'settings', 'policy', 'audit-log', 'rule-suggestion', 'whatsapp'] as const;
const REOPEN_DELAY_MS = 5000;
// EventSource.CLOSED, spelled out because the demo and Storybook replace the global with a stub.
const CLOSED = 2;

interface ControlEventHandlers {
  onTopic: (topic: string) => void;
  onLiveChange?: (live: boolean) => void;
}

// One stream for the whole page. At a plain LAN address the app is served over HTTP/1.1, where a browser allows six connections per host across all its tabs, and one stream per subscriber used them all up: every later request then waited forever.
const subscribers = new Set<ControlEventHandlers>();
let source: EventSource | null = null;
let reopenTimer: ReturnType<typeof setTimeout> | undefined;
let live = false;
let dropped = false;

function setLive(next: boolean): void {
  live = next;
  for (const { onLiveChange } of subscribers) onLiveChange?.(next);
}

function announce(topic: string): void {
  for (const { onTopic } of subscribers) onTopic(topic);
}

function open(): void {
  const stream = new EventSource('/api/events');
  source = stream;
  stream.onopen = () => {
    setLive(true);
    if (dropped) TOPICS.forEach(announce);
    dropped = false;
  };
  stream.onmessage = (event) => announce(event.data);
  stream.onerror = () => {
    dropped = true;
    setLive(false);
    reportConnectionTrouble();
    if (stream.readyState === CLOSED) reopenTimer = setTimeout(open, REOPEN_DELAY_MS);
  };
}

function close(): void {
  clearTimeout(reopenTimer);
  source?.close();
  source = null;
  live = false;
  dropped = false;
}

/**
 * Subscribes to the server's change feed until the returned function is called.
 * After a drop, every topic is announced once, since the changes made meanwhile
 * were missed. A browser retries a lost connection by itself but gives up for
 * good on an error status, which is what a proxy sends while the app restarts,
 * so that case is reopened here.
 */
export function subscribeControlEvents(handlers: ControlEventHandlers): () => void {
  subscribers.add(handlers);
  if (!source) open();
  else if (live) handlers.onLiveChange?.(true);
  return () => {
    if (subscribers.delete(handlers) && subscribers.size === 0) close();
  };
}
