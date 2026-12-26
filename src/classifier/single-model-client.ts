import { setTimeout as sleep } from 'node:timers/promises';
import { createLogger } from '../cli/logger.ts';
import type { ChatRequest, ChatResponse, LlmClient } from './llm-client.ts';
import type { ModelSource } from '../types.ts';

type Chat = Pick<LlmClient, 'chat'>;

interface SingleModelOptions {
  cancelled: AbortSignal;
  retryWaitMs?: number;
}

const logger = createLogger('single-model-client');

// Long enough for a limit counted per minute to ease.
const RETRY_WAIT_MS = 20_000;
const MAX_ATTEMPTS = 3;

/** The model to ask for by name, to get the one behind this reply again. Only a router answers with another one than it was asked for. */
export function modelBehind({ router, answeredBy, model }: ModelSource): string {
  return router ? (answeredBy ?? model) : model;
}

/**
 * A client whose first reply decides which model gives all the others, for
 * comparing verdicts with each other. Behind a router, or with a local
 * fallback, each call could otherwise get a different model. The chosen one is
 * asked again when it fails, never replaced; once it has failed that often,
 * later calls fail at once, so a used-up quota doesn't make them all wait.
 */
export function createSingleModelClient(first: Chat, clientFor: (backend: ModelSource['backend']) => Chat, { cancelled, retryWaitMs = RETRY_WAIT_MS }: SingleModelOptions): Chat {
  let chosen: { model: string; client: Chat } | null = null;
  let givenUp: Error | null = null;

  async function askChosen({ model, client }: { model: string; client: Chat }, request: ChatRequest): Promise<ChatResponse> {
    if (givenUp) throw givenUp;
    for (let attempt = 1; ; attempt++) {
      try {
        return await client.chat({ ...request, model });
      } catch (err) {
        if (cancelled.aborted) throw err;
        const error = err instanceof Error ? err.message : String(err);
        logger.warn({ model, attempt, error }, 'the model chosen for this comparison failed');
        if (attempt === MAX_ATTEMPTS) {
          givenUp = new Error(`${model} stopped answering: ${error}`, { cause: err });
          throw givenUp;
        }
        await sleep(retryWaitMs, undefined, { signal: cancelled });
      }
    }
  }

  return {
    async chat(request) {
      if (chosen) return askChosen(chosen, request);
      const reply = await first.chat(request);
      if (reply.source) {
        chosen = { model: modelBehind(reply.source), client: clientFor(reply.source.backend) };
        logger.info({ backend: reply.source.backend, model: chosen.model }, 'comparing with one model');
      }
      return reply;
    },
  };
}
