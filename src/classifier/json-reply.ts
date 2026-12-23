function hasRequiredKeys(value: unknown, schema: object): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const required = 'required' in schema && Array.isArray(schema.required) ? (schema.required as string[]) : [];
  return required.every((key) => key in value);
}

/**
 * Finds the JSON object in a model's reply, dropping the code fence, preamble
 * or reasoning text some models wrap around it. Returns null when there is no
 * object carrying every key the schema requires, so the caller can tell a
 * server that ignored the schema from one that followed it.
 */
export function extractJsonReply(content: string, schema: object): string | null {
  const end = content.lastIndexOf('}');
  for (let start = content.indexOf('{'); start !== -1 && start < end; start = content.indexOf('{', start + 1)) {
    const candidate = content.slice(start, end + 1);
    try {
      if (hasRequiredKeys(JSON.parse(candidate), schema)) return candidate;
    } catch {
      continue;
    }
  }
  return null;
}
