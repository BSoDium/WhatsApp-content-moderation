interface ObjectSchema {
  required?: string[];
  properties?: Record<string, { type?: string }>;
}

function matchesSchema(value: unknown, { required = [], properties = {} }: ObjectSchema): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const reply = value as Record<string, unknown>;
  return required.every((key) => {
    const type = properties[key]?.type;
    if (type === 'boolean' || type === 'string') return typeof reply[key] === type;
    return key in reply;
  });
}

/**
 * Finds the JSON object in a model's reply, dropping the code fence, preamble
 * or reasoning text some models wrap around it. Returns null when there is no
 * object carrying every key the schema requires with the right type, so the caller can tell a
 * server that ignored the schema from one that followed it.
 */
export function extractJsonReply(content: string, schema: object): string | null {
  const end = content.lastIndexOf('}');
  for (let start = content.indexOf('{'); start !== -1 && start < end; start = content.indexOf('{', start + 1)) {
    const candidate = content.slice(start, end + 1);
    try {
      if (matchesSchema(JSON.parse(candidate), schema)) return candidate;
    } catch {
      continue;
    }
  }
  return null;
}
