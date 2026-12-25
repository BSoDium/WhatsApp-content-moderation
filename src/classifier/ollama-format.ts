interface ObjectFormat {
  properties?: Record<string, { type?: string; enum?: readonly unknown[] }>;
  required?: readonly string[];
}

const PREFIX_DIGITS = 2;
// A model can ramble inside a string until the request times out; no field here needs more than two sentences.
const MAX_TEXT_LENGTH = 300;

function prefixed(name: string, position: number): string {
  return `${String(position + 1).padStart(PREFIX_DIGITS, '0')}_${name}`;
}

/**
 * Rewrites a JSON schema for Ollama, which makes the model fill the fields in
 * alphabetical order rather than the schema's own (ollama/ollama#18717). Left
 * alone, the classifier's "flagged" comes before the answers meant to lead to
 * it. Numbering the names keeps the order on any version; `restore` takes the
 * numbers off a reply. A lone field keeps its name, since it has no order to
 * keep and a number can change a small model's answer. Free text gets a length
 * limit.
 */
export function ollamaFormat(format: object) {
  const { properties = {}, required = [] } = format as ObjectFormat;
  const names = Object.keys(properties);
  const numbered = new Map(names.length > 1 ? names.map((name, i) => [name, prefixed(name, i)]) : []);
  const originals = new Map([...numbered].map(([name, number]) => [number, name]));
  const rename = (name: string) => numbered.get(name) ?? name;

  return {
    format: {
      ...format,
      properties: Object.fromEntries(
        Object.entries(properties).map(([name, property]) => [
          rename(name),
          property.type === 'string' && !property.enum ? { maxLength: MAX_TEXT_LENGTH, ...property } : property,
        ]),
      ),
      required: required.map(rename),
    },
    rename,
    restore(json: string): string {
      const reply = JSON.parse(json) as Record<string, unknown>;
      return JSON.stringify(Object.fromEntries(Object.entries(reply).map(([name, value]) => [originals.get(name) ?? name, value])));
    },
  };
}
