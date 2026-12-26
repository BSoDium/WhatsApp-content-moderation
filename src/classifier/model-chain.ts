import { createLogger } from '../cli/logger.ts';
import { usableReply } from './usable-reply.ts';
import type { ChatRequest, ChatResponse, LlmClient } from './llm-client.ts';

const logger = createLogger('model-chain');

/** The models named in a comma-separated setting, in order, without blanks. */
export function parseModelList(value: string): string[] {
  return value.split(',').map((name) => name.trim()).filter(Boolean);
}

/**
 * Asks one API's models in turn until one gives a usable answer: the request's
 * own first, then `backups`. Free plans cap each model, so the next one often
 * still answers. They share `timeoutMs`, each getting an equal part of what is
 * left, so a slow model can't use up the time of the ones after it. Throws
 * with every model's error when none answers.
 */
export function withModelChain(createClient: (timeoutMs: number) => LlmClient, backups: string[], { timeoutMs, signal }: { timeoutMs: number; signal?: AbortSignal }): LlmClient {
  async function chat(request: ChatRequest): Promise<ChatResponse> {
    const deadline = Date.now() + timeoutMs;
    const models = [...new Set([request.model, ...backups])];
    const errors: string[] = [];
    for (const [index, model] of models.entries()) {
      const share = Math.floor((deadline - Date.now()) / (models.length - index));
      if (share <= 0) break;
      try {
        return await usableReply(createClient(share), { ...request, model });
      } catch (err) {
        if (signal?.aborted) throw err;
        const error = err instanceof Error ? err.message : String(err);
        errors.push(`${model}: ${error}`);
        logger.warn({ model, next: models[index + 1] ?? null, error }, 'this API model gave no usable answer');
      }
    }
    throw new Error(errors.join('; '));
  }
  return { chat, listModels: () => createClient(timeoutMs).listModels() };
}
