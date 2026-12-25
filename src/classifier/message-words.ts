// Common words that say nothing about what a message is about, in the languages the examples above cover.
const FILLER_WORDS = new Set(
  (
    'about been come could does dont from good have here just know like more much never only really some still that them then there they this today very want well were what when where will with would your youre ' +
    'alors aussi avec avoir bien cette comme dans demain elle encore etre faire fais fait jamais juste mais meme moins nous parce pour pourquoi quand quel quelle quoi rien sans suis sont toujours tout tres vais veux viens vraiment votre vous ' +
    'ahora algo aqui bien como cuando donde eres esta estas este esto hacer hasta mucho nada nunca para pero porque puede puedes quiero siempre solo tambien tengo tiene tienes todo vamos ' +
    'aber auch dann dein deine doch eine einen haben habe heute ich immer kann mein meine mich mehr nicht nein noch oder schon sehr sind wenn wieder wird'
  ).split(' '),
);
const MIN_TOPIC_WORD_LENGTH = 4;

const ACCENTS = /[\u0300-\u036f]/g;
const WORDS_AND_EMOJI = /[\p{L}\p{M}\p{N}]+|\p{Extended_Pictographic}/gu;

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

function tokens(text: string): string[] {
  return text.normalize('NFD').replace(ACCENTS, '').toLowerCase().match(WORDS_AND_EMOJI) ?? [];
}

/** Equal for two messages that say the same but for case, accents, spacing and punctuation. Emoji count. */
export function textKey(text: string): string {
  return tokens(text).join(' ') || text.trim();
}

// Segmented rather than split on spaces, which Chinese, Japanese and Thai don't put between words.
export function wordCount(text: string): number {
  return [...wordSegmenter.segment(text)].filter(({ isWordLike }) => isWordLike).length;
}

/** The words that say what a message is about. */
export function topicWords(text: string): Set<string> {
  return new Set(tokens(text).filter((word) => word.length >= MIN_TOPIC_WORD_LENGTH && !FILLER_WORDS.has(word)));
}
