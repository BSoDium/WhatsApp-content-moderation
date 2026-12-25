import { extractJsonReply, withoutReasoning } from './json-reply.ts';
import { withTimeout } from './request-signal.ts';
import type { ChatRequest, ChatResponse, InstalledModel, LlmClient } from './llm-client.ts';
import type { ModelExchange, ModelSource } from '../types.ts';

const ERROR_BODY_PREVIEW_CHARS = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_UNPROCESSABLE = 422;
// The statuses servers use to refuse a parameter.
const REFUSAL_STATUSES = new Set([HTTP_BAD_REQUEST, HTTP_NOT_FOUND, HTTP_UNPROCESSABLE]);
// FreeLLMAPI answers 502 with this code when a model ignored the requested format.
const FORMAT_IGNORED = /format_ignored/;
// FreeLLMAPI alone sends this: '<provider>/<model>', or one word such as 'cache' when no provider was asked.
const ROUTED_VIA_HEADER = 'x-routed-via';
const REDACTED_KEY = '[key]';

interface OpenAiClientConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  // Ends a request before its timeout. Only background work passes one.
  signal?: AbortSignal;
}

interface CompletionResponse {
  model?: unknown;
  // Servers name the reasoning field either way.
  choices?: { message?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }; finish_reason?: unknown }[];
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function withoutTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, '');
}

function routerOf(headers: Headers): ModelSource['router'] {
  const routedVia = headers.get(ROUTED_VIA_HEADER);
  if (routedVia === null) return null;
  const slash = routedVia.indexOf('/');
  return { name: 'FreeLLMAPI', provider: slash > 0 ? routedVia.slice(0, slash) : null };
}

function hostOf(url: string): string | null {
  return URL.canParse(url) ? new URL(url).host : null;
}

type Downgrade = 'json_mode' | 'no_response_format' | 'no_temperature' | 'max_completion_tokens';

// Which request features a server/model pair has refused, so later calls skip the doomed first attempt instead of paying for it every time.
const knownDowngrades = new Map<string, Set<Downgrade>>();
// Kept apart, so a long background prompt that a model stumbles on never changes how live messages are judged.
const backgroundDowngrades = new Map<string, Set<Downgrade>>();

// Tried in order against a refusal's body: each names a parameter some servers or models reject (json_schema on many open servers, temperature and max_tokens on OpenAI reasoning models).
const DOWNGRADE_TRIGGERS: readonly [Downgrade, RegExp][] = [
  ['json_mode', /response_format|json_schema|json mode|format_ignored/i],
  ['no_response_format', /response_format|json_object|json mode/i],
  ['no_temperature', /temperature/i],
  ['max_completion_tokens', /max_tokens/i],
];

// Not every OpenAI-compatible server accepts a JSON schema; plain JSON mode plus the schema spelled out in the prompt is the widely supported fallback.
function withSchemaInPrompt(request: ChatRequest): ChatRequest['messages'] {
  const schemaNote = `Reply with a single JSON object matching this JSON schema, and nothing else:\n${JSON.stringify(request.format)}`;
  // Added to the existing system message, since some chat templates reject a second one.
  const systemIndex = request.messages.findIndex(({ role }) => role === 'system');
  if (systemIndex === -1) return [{ role: 'system', content: schemaNote }, ...request.messages];
  return request.messages.map((message, i) => (i === systemIndex ? { ...message, content: `${message.content}\n\n${schemaNote}` } : message));
}

function responseFormat({ format }: ChatRequest, downgrades: ReadonlySet<Downgrade>) {
  if (format === undefined || downgrades.has('no_response_format')) return undefined;
  if (downgrades.has('json_mode')) return { type: 'json_object' };
  // strict is off because OpenAI's strict mode rejects any schema lacking additionalProperties:false, which would make every call a 400 plus a retry.
  return { type: 'json_schema', json_schema: { name: 'response', strict: false, schema: format } };
}

// A server can quote the key as sent, JSON-escaped or URL-encoded.
function spellings(key: string): string[] {
  const escaped = JSON.stringify(key).slice(1, -1);
  return [key, escaped, escaped.replaceAll('/', '\\/'), encodeURIComponent(key)];
}

function requestBody(request: ChatRequest, downgrades: ReadonlySet<Downgrade>) {
  const { model, messages, format, options } = request;
  const jsonMode = format !== undefined && downgrades.has('json_mode');
  const tokenLimitKey = downgrades.has('max_completion_tokens') ? 'max_completion_tokens' : 'max_tokens';
  return {
    model,
    messages: jsonMode ? withSchemaInPrompt(request) : messages,
    stream: false,
    temperature: downgrades.has('no_temperature') ? undefined : options?.temperature,
    [tokenLimitKey]: options?.num_predict,
    response_format: responseFormat(request, downgrades),
  };
}

function nextDowngrade(errorBody: string, request: ChatRequest, applied: ReadonlySet<Downgrade>): Downgrade | null {
  for (const [downgrade, trigger] of DOWNGRADE_TRIGGERS) {
    if (applied.has(downgrade) || !trigger.test(errorBody)) continue;
    if ((downgrade === 'json_mode' || downgrade === 'no_response_format') && request.format === undefined) continue;
    if (downgrade === 'no_temperature' && request.options?.temperature === undefined) continue;
    if (downgrade === 'max_completion_tokens' && request.options?.num_predict === undefined) continue;
    return downgrade;
  }
  return null;
}

/**
 * A client for any server speaking the OpenAI chat-completions API (OpenAI,
 * OpenRouter, vLLM, LiteLLM, FreeLLMAPI, ...). Throws on a transport error, a
 * non-2xx status or a reply with no text, like the Ollama client, so callers'
 * fail-open handling is identical for both.
 */
export function createOpenAiClient({ baseUrl, apiKey: rawKey, timeoutMs, signal: cancelled }: OpenAiClientConfig): LlmClient {
  const apiKey = rawKey.trim();
  const keySpellings = apiKey ? spellings(apiKey) : [];
  const root = withoutTrailingSlashes(baseUrl.trim());
  const learned = cancelled ? backgroundDowngrades : knownDowngrades;

  // Error text reaches the logs and the Settings page, and some servers quote the key they refuse.
  function redacted(text: string): string {
    return keySpellings.reduce((cleaned, spelling) => cleaned.replaceAll(spelling, REDACTED_KEY), text);
  }

  async function call(path: string, init: RequestInit, signal: AbortSignal): Promise<Response> {
    if (!root) throw new Error('API base URL is not set');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    try {
      return await fetch(`${root}${path}`, { ...init, headers, signal });
    } catch (err) {
      throw new Error(redacted(err instanceof Error ? err.message : String(err)), { cause: err });
    }
  }

  function failure(status: number, body: string): Error {
    const preview = redacted(body).slice(0, ERROR_BODY_PREVIEW_CHARS);
    return new Error(`LLM provider returned ${status}${preview ? `: ${preview}` : ''}`);
  }

  // Sends the request, dropping whatever features the server says it refuses, and remembers each refusal.
  async function complete(request: ChatRequest, downgrades: Set<Downgrade>, cacheKey: string, signal: AbortSignal): Promise<ChatResponse> {
    let sent = { body: requestBody(request, downgrades), at: Date.now() };
    const record = (outcome: Partial<Pick<ModelExchange, 'reply' | 'reasoning' | 'answeredBy' | 'error'>>) =>
      request.onExchange?.({ backend: 'api', request: sent.body, reply: null, reasoning: null, answeredBy: null, error: null, ...outcome, durationMs: Date.now() - sent.at });
    const recordingFailure = async <T>(attempt: Promise<T>): Promise<T> => {
      try {
        return await attempt;
      } catch (err) {
        record({ error: redacted(err instanceof Error ? err.message : String(err)) });
        throw err;
      }
    };
    const send = () => {
      sent = { body: requestBody(request, downgrades), at: Date.now() };
      return recordingFailure(call('/chat/completions', { method: 'POST', body: JSON.stringify(sent.body) }, signal));
    };

    let res = await send();
    while (!res.ok) {
      const body = await res.text().catch(() => '');
      record({ error: failure(res.status, body).message });
      const downgrade = REFUSAL_STATUSES.has(res.status) || FORMAT_IGNORED.test(body) ? nextDowngrade(body, request, downgrades) : null;
      if (!downgrade) throw failure(res.status, body);
      downgrades.add(downgrade);
      learned.set(cacheKey, new Set(downgrades));
      res = await send();
    }

    const completion = (await recordingFailure(res.json())) as CompletionResponse;
    const choice = completion.choices?.[0];
    const content = choice?.message?.content;
    record({
      reply: typeof content === 'string' ? content : null,
      reasoning: textOrNull(choice?.message?.reasoning_content) ?? textOrNull(choice?.message?.reasoning),
      answeredBy: textOrNull(completion.model),
      error: typeof content === 'string' ? null : 'no message content',
    });
    if (typeof content !== 'string') throw new Error('LLM provider returned no message content');
    const source: ModelSource = { backend: 'api', model: request.model, answeredBy: textOrNull(completion.model), host: hostOf(root), router: routerOf(res.headers), fallbackError: null };
    const result: ChatResponse = { message: { content }, source };
    if (choice?.finish_reason === 'length') result.done_reason = 'length';
    return result;
  }

  return {
    async chat(request) {
      if (!request.model) throw new Error('API model is not set');
      // One budget for the whole call, retries included, so a call never outlasts the configured timeout.
      const signal = withTimeout(timeoutMs, cancelled);
      const cacheKey = `${root}|${request.model}`;
      const downgrades = new Set([...(knownDowngrades.get(cacheKey) ?? []), ...(learned.get(cacheKey) ?? [])]);

      const reply = await complete(request, downgrades, cacheKey, signal);
      if (request.format === undefined) return { ...reply, message: { content: withoutReasoning(reply.message.content) } };
      if (reply.done_reason === 'length') return reply;
      const json = extractJsonReply(reply.message.content, request);
      if (json !== null) return { ...reply, message: { content: json } };
      if (downgrades.has('json_mode')) return reply;

      // Some servers accept json_schema and silently ignore it, so the model never saw the schema; spell it out in the prompt once before giving up.
      downgrades.add('json_mode');
      const retried = await complete(request, downgrades, cacheKey, signal);
      const retriedJson = retried.done_reason === 'length' ? null : extractJsonReply(retried.message.content, request);
      if (retriedJson === null) return retried;
      learned.set(cacheKey, new Set(downgrades));
      return { ...retried, message: { content: retriedJson } };
    },

    async listModels() {
      const res = await call('/models', { method: 'GET' }, AbortSignal.timeout(timeoutMs));
      if (!res.ok) throw failure(res.status, await res.text().catch(() => ''));
      const { data } = (await res.json()) as { data?: { id?: unknown; available?: unknown }[] };
      // FreeLLMAPI lists its whole catalogue and marks what has no key as unavailable.
      const models: InstalledModel[] = (data ?? []).flatMap(({ id, available }) => (typeof id === 'string' && available !== false ? [{ name: id, sizeBytes: null }] : []));
      return models;
    },
  };
}
