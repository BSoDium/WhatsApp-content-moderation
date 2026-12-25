import { EventEmitter } from 'node:events';

export type ControlEventTopic = 'contacts' | 'roster' | 'audit-log' | 'settings' | 'policy' | 'rule-suggestion' | 'whatsapp';

const emitter = new EventEmitter();
// One control server can hold many concurrent SSE connections (browser tabs) — all
// listening to the same topics, not a leak.
emitter.setMaxListeners(0);

let heldTopics: Set<ControlEventTopic> | null = null;

export function emitControlEvent(topic: ControlEventTopic): void {
  if (heldTopics) heldTopics.add(topic);
  else emitter.emit('event', topic);
}

/** Delays every event emitted by the synchronous `run` until it returns or throws, each topic once. */
export function holdControlEvents<T>(run: () => T): T {
  const topics = new Set<ControlEventTopic>();
  heldTopics = topics;
  try {
    return run();
  } finally {
    heldTopics = null;
    for (const topic of topics) emitControlEvent(topic);
  }
}

/**
 * Subscribes to every control-data change (a contact learned/renamed, the
 * roster changing, a new audit-log entry) so a caller — the control
 * server's SSE endpoint — can push a "something changed, go refetch" signal
 * to connected browser tabs instead of them polling on a fixed interval.
 *
 * @returns {() => void} unsubscribe
 */
export function onControlEvent(listener: (topic: ControlEventTopic) => void): () => void {
  emitter.on('event', listener);
  return () => emitter.off('event', listener);
}
