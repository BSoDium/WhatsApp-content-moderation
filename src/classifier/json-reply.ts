interface ObjectSchema {
  required?: readonly string[];
  properties?: Record<string, { type?: string; enum?: readonly unknown[] }>;
}

export interface ReplyShape {
  format?: ObjectSchema;
  // The fields the caller can't do without, when that is fewer than the schema asks for.
  requiredKeys?: readonly string[];
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function hasKeys(reply: Record<string, unknown>, keys: readonly string[], properties: ObjectSchema['properties'] = {}): boolean {
  return keys.every((key) => {
    const { type, enum: allowed } = properties[key] ?? {};
    if (allowed && !allowed.includes(reply[key])) return false;
    if (type === 'boolean' || type === 'string') return typeof reply[key] === type;
    return key in reply;
  });
}

const REASONING_START = /<(?:think|thinking|thought|reasoning)>|\[THINK\]|◁think▷/i;
const REASONING_END = /<\/(?:think|thinking|thought|reasoning)>|\[\/THINK\]|◁\/think▷/gi;
const FENCED_OBJECT = /^([^{}`]*)```(?:json)?\s*(\{[\s\S]*\})\s*```$/i;

/** Removes the reasoning some models write before their answer, including a block cut off before it closed. */
export function withoutReasoning(content: string): string {
  const end = [...content.matchAll(REASONING_END)].at(-1);
  const answer = end ? content.slice(end.index + end[0].length) : content;
  const unfinished = answer.search(REASONING_START);
  return (unfinished === -1 ? answer : answer.slice(0, unfinished)).trim();
}

// A lead-in that opens a reasoning block means the fence holds a draft.
function fencedObject(text: string): string {
  const [, leadIn = '', object = ''] = FENCED_OBJECT.exec(text) ?? [];
  return REASONING_START.test(leadIn) ? '' : object;
}

/**
 * Returns the JSON object a model replied with, or null when the reply isn't
 * exactly one object carrying the required keys with the right types. Only a
 * code fence, one line of introduction to it and leading reasoning are
 * tolerated around it. An object found anywhere else may be a draft verdict,
 * or text the contact wrote and the model quoted.
 */
export function extractJsonReply(content: string, { format = {}, requiredKeys }: ReplyShape): string | null {
  const keys = requiredKeys ?? format.required ?? [];
  const reasoningEnds = [...content.matchAll(REASONING_END)].map((end) => end.index + end[0].length);

  // From the start, then after the first closing tag, then after the last: the contact can type a tag too, and a quoted one must not cut the answer that quotes it.
  for (const start of new Set([0, reasoningEnds.at(0) ?? 0, reasoningEnds.at(-1) ?? 0])) {
    const text = content.slice(start).trim();
    for (const candidate of [text, fencedObject(text)]) {
      const reply = parseObject(candidate);
      if (reply) return hasKeys(reply, keys, format.properties) ? candidate : null;
    }
  }
  return null;
}
