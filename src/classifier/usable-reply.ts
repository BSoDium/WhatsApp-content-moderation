import { extractJsonReply } from './json-reply.ts';
import type { ChatRequest, ChatResponse, LlmClient } from './llm-client.ts';

/** Asks a client and throws when the reply is empty, cut off or not the requested JSON, so that another model can be asked instead. */
export async function usableReply(client: LlmClient, request: ChatRequest): Promise<ChatResponse> {
  const reply = await client.chat(request);
  const { content } = reply.message;
  if (content.trim() === '') throw new Error('empty reply');
  if (request.format && reply.done_reason === 'length') throw new Error('reply was cut off');
  if (request.format && extractJsonReply(content, request) === null) throw new Error('reply does not match the requested JSON');
  return reply;
}
