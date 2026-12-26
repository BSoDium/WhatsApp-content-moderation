const GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789';
// Letters outside the Latin script can be wider, even in a monospace font, and punctuation decides where a line may break.
const REPLACEABLE = /[\p{Script=Latin}\p{N}]/u;

function randomGlyph(): string {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
}

/** Random letters in the shape of a text: in a monospace font it wraps exactly as the text does. */
export function scramble(text: string): string {
  return Array.from(text, (char) => (REPLACEABLE.test(char) ? randomGlyph() : char)).join('');
}

/** Swaps a share of the letters for other random ones, so that a scrambled text shimmers instead of flickering. */
export function shuffle(scrambled: string, share: number): string {
  return Array.from(scrambled, (char) => (REPLACEABLE.test(char) && Math.random() < share ? randomGlyph() : char)).join('');
}
