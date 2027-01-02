import {stripMarkdown} from '@pocketpalai/react-native-speech/engine-sdk';

/** Longest piece sent to the model in one request. */
export const CHATTERBOX_MAX_CHARS = 200;

const DEVANAGARI_LETTER = /[\u0904-\u0939\u0958-\u095F]/g;
const LATIN_LETTER = /[A-Za-z]/g;
const SPEAKABLE = /[A-Za-z0-9\u0900-\u097F]/;

/**
 * The model reads the language from a `[xx]` tag. A sentence that is mostly
 * Devanagari is Hindi; a few Hindi words inside English stay English.
 */
export const detectLanguage = (text: string): 'en' | 'hi' => {
  const hindi = text.match(DEVANAGARI_LETTER)?.length ?? 0;
  const latin = text.match(LATIN_LETTER)?.length ?? 0;
  return hindi > 0 && hindi >= latin ? 'hi' : 'en';
};

export const toPrompt = (sentence: string): string =>
  `[${detectLanguage(sentence)}]${sentence.toLowerCase().normalize('NFKD')}`;

const splitLong = (sentence: string): string[] => {
  const pieces: string[] = [];
  let rest = sentence;
  while (rest.length > CHATTERBOX_MAX_CHARS) {
    const head = rest.slice(0, CHATTERBOX_MAX_CHARS + 1);
    let cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '));
    cut = cut > 0 ? cut + 1 : head.lastIndexOf(' ');
    if (cut <= 0) {
      cut = CHATTERBOX_MAX_CHARS;
    }
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  pieces.push(rest);
  return pieces;
};

/** A sentence ends at . ! ? or the danda followed by a space, or at a newline. */
const BOUNDARY = /[.!?\u0964]+["')\]]*(?=\s)|\n/;

/**
 * Cuts the finished sentences off the front of `buffer`. With `flush`, the
 * unfinished tail is returned too.
 */
export const takeSentences = (
  buffer: string,
  flush = false,
): {sentences: string[]; rest: string} => {
  const found: string[] = [];
  let rest = buffer;
  let match = BOUNDARY.exec(rest);
  while (match) {
    const end = match.index + match[0].length;
    found.push(rest.slice(0, end));
    rest = rest.slice(end);
    match = BOUNDARY.exec(rest);
  }
  if (flush) {
    found.push(rest);
    rest = '';
  }
  const sentences = found
    .map(s => stripMarkdown(s).trim())
    .filter(s => SPEAKABLE.test(s))
    .flatMap(splitLong);
  return {sentences, rest};
};
