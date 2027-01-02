import examples from './examples.json';

/**
 * Picks example chats close to how this chat started and adds them to SOL's
 * system prompt, so the model has something to copy the tone from.
 *
 * The choice depends only on the first user message. The system prompt then
 * stays the same for the whole chat and llama.cpp can reuse its cache.
 */

// Each entry: [user, SOL, user, SOL]
const EXAMPLES = examples as string[][];
const MAX_EXAMPLES = 2;
const MAX_EXAMPLE_CHARS = 600;
// Words too common to say anything about the topic.
const STOP_WORDS = new Set(
  (
    'sol a an the i me my you your is am are was it to of in on for and or but ' +
    'do can so what how this that with have has be not ' +
    'main mein mujhe mera meri tum hai hoon hain tha thi ho ka ki ke ko se ' +
    'aur par toh kya nahi na bhi ye yeh wo aaj ' +
    'मैं मुझे मेरा मेरी तुम है हूँ हैं था थी का की के को से और पर तो क्या नहीं भी यह आज में'
  ).split(' '),
);

const words = (text: string): string[] =>
  (
    text.toLowerCase().match(/[a-z0-9]+|[\u0900-\u0963\u0966-\u097f]+/g) ?? []
  ).filter(word => !STOP_WORDS.has(word));

const isDevanagari = (text: string) => /[\u0900-\u097f]/.test(text);

interface IndexedExample {
  turns: string[];
  opening: Set<string>;
  all: Set<string>;
  devanagari: boolean;
}

let index: {items: IndexedExample[]; weight: Map<string, number>} | null = null;

const buildIndex = () => {
  const items = EXAMPLES.map(turns => ({
    turns,
    opening: new Set(words(turns[0]!)),
    all: new Set(words(turns.filter((_, i) => i % 2 === 0).join(' '))),
    devanagari: isDevanagari(turns[0]!),
  }));
  const count = new Map<string, number>();
  items.forEach(item =>
    item.all.forEach(word => count.set(word, (count.get(word) ?? 0) + 1)),
  );
  const weight = new Map<string, number>();
  count.forEach((n, word) => weight.set(word, Math.log(items.length / n)));
  return {items, weight};
};

export const findSolExamples = (opening: string): string[][] => {
  const query = [...new Set(words(opening))];
  if (query.length === 0) {
    return [];
  }
  index = index ?? buildIndex();
  const {items, weight} = index;
  const devanagari = isDevanagari(opening);

  return items
    .filter(item => item.devanagari === devanagari)
    .map(item => {
      const score = query.reduce((sum, word) => {
        const w = weight.get(word) ?? 0;
        return (
          sum + (item.opening.has(word) ? 2 * w : item.all.has(word) ? w : 0)
        );
      }, 0);
      return {item, score: score / Math.sqrt(item.all.size || 1)};
    })
    .filter(
      ({item, score}) =>
        score > 1 && item.turns.join('').length <= MAX_EXAMPLE_CHARS,
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_EXAMPLES)
    .map(({item}) => item.turns);
};

export const buildSolExampleBlock = (opening: string): string => {
  const found = findSolExamples(opening);
  if (found.length === 0) {
    return '';
  }
  const chats = found.map(turns =>
    turns
      .map((text, i) => `${i % 2 === 0 ? 'User' : 'SOL'}: ${text}`)
      .join('\n'),
  );
  return (
    'Example chats, only to show your tone. They are not part of this ' +
    'conversation, so never mention their details.\n\n' +
    chats.join('\n\n')
  );
};
