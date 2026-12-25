import { EventEmitter, once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import type { ChatRequest, ChatResponse, LlmClient } from './llm-client.ts';

// Long enough to cover the gap between two messages of a burst, so a background call isn't started only to be cut off by the next one.
const QUIET_MS = 3000;

const liveCalls = new EventEmitter();
let running = 0;
let lastEndedAt = -Infinity;

/** Marks a client's calls as live moderation, which background calls make way for. */
export function asLive(client: LlmClient): LlmClient {
  return {
    ...client,
    async chat(request) {
      running += 1;
      liveCalls.emit('start');
      try {
        return await client.chat(request);
      } finally {
        running -= 1;
        lastEndedAt = performance.now();
        if (running === 0) liveCalls.emit('idle');
      }
    },
  };
}

async function waitForQuiet(quietMs: number, signal: AbortSignal): Promise<void> {
  for (;;) {
    signal.throwIfAborted();
    const remaining = lastEndedAt + quietMs - performance.now();
    if (running > 0) await once(liveCalls, 'idle', { signal });
    else if (remaining > 0) await sleep(remaining, undefined, { signal });
    else return;
  }
}

/**
 * A client for work nobody's safety depends on. A local model answers one
 * request at a time, so a long call would hold up a message waiting to be
 * judged, past the classifier's timeout at worst. Each call therefore waits
 * until live moderation is quiet, and is cut off and started over when live
 * moderation needs the model. `createClient` builds a client bound to a
 * signal; `cancelled` ends the work for good. Calls start at least `gapMs`
 * apart, so that a fast API's rate limit is left for live moderation.
 */
export function createBackgroundClient(createClient: (signal: AbortSignal) => LlmClient, cancelled: AbortSignal, { quietMs = QUIET_MS, gapMs = 0 } = {}): Pick<LlmClient, 'chat'> {
  let lastStartedAt = -Infinity;
  return {
    async chat(request: ChatRequest): Promise<ChatResponse> {
      for (;;) {
        await sleep(Math.max(lastStartedAt + gapMs - performance.now(), 0), undefined, { signal: cancelled });
        await waitForQuiet(quietMs, cancelled);
        // A live call can start between the wait ending and this line, too early for the listener below.
        if (running > 0) continue;
        lastStartedAt = performance.now();
        const preempted = new AbortController();
        const preempt = () => preempted.abort();
        liveCalls.once('start', preempt);
        try {
          return await createClient(AbortSignal.any([cancelled, preempted.signal])).chat(request);
        } catch (err) {
          if (cancelled.aborted || !preempted.signal.aborted) throw err;
        } finally {
          liveCalls.off('start', preempt);
        }
      }
    },
  };
}
