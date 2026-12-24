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

// The index after the brace closing the one at `start`, or -1 when it never closes.
function objectEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

/** Removes the reasoning some models write before their answer, including a block cut off before it closed. */
export function withoutReasoning(content: string): string {
  return content
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '')
    .replace(/^[\s\S]*<\/think(?:ing)?>/i, '')
    .replace(/<think(?:ing)?>[\s\S]*$/i, '')
    .trim();
}

/**
 * Finds the JSON object in a model's reply, dropping the code fence or prose
 * around it. Returns null when no object carries the required keys with the
 * right types, or when several do and disagree: a guess between two verdicts
 * could delete a harmless message.
 */
export function extractJsonReply(content: string, { format = {}, requiredKeys }: ReplyShape): string | null {
  const keys = requiredKeys ?? format.required ?? [];
  const found: { text: string; answer: string }[] = [];

  for (let start = content.indexOf('{'); start !== -1; ) {
    const end = objectEnd(content, start);
    const text = end === -1 ? '' : content.slice(start, end);
    const reply = parseObject(text);
    if (reply && hasKeys(reply, keys, format.properties)) found.push({ text, answer: JSON.stringify(keys.map((key) => reply[key])) });
    start = content.indexOf('{', reply ? end : start + 1);
  }

  if (found.some(({ answer }) => answer !== found[0].answer)) return null;
  return found.at(0)?.text ?? null;
}
