/**
 * "Giggle for me" asks Sol to do it, not to explain it. This spots such
 * requests and tells any model how to act them out.
 */
type Delivery = {speed: number; pitch: number; sayLaughs: boolean};

export interface Performance {
  act: string;
  directive: string;
  delivery: Delivery;
}

const ACTS: Record<string, [how: string, speed: number, pitch: number]> = {
  giggle: ['Begin with "Hehehe!" and add a playful line.', 1.06, 1.1],
  laugh: ['Begin with "Hahaha!" and say what tickles you.', 1.06, 1.08],
  smile: ['Say something warm, such as "Aww, you made me smile 😊".', 1, 1.04],
  sigh: ['Begin with "Haah..." and add a soft, slow line.', 0.92, 0.95],
  cry: [
    'Play-act it: begin with "Haah..." then a small shaky line with "..." pauses.',
    0.9,
    0.94,
  ],
  happy: ['Sound delighted, with exclamations.', 1.07, 1.08],
  excited: ['Sound thrilled, in short quick exclamations!', 1.1, 1.1],
  sad: ['Speak gently and slowly, with "..." pauses.', 0.9, 0.93],
  angry: [
    'Play a mild, playful grumpiness: "Hmph!" Never insult the user.',
    1.05,
    0.94,
  ],
  surprised: ['Begin with "Oh! Wow!" and react.', 1.08, 1.1],
  scared: ['Play-act nervousness: "Eek..." with small pauses.', 1.05, 1.08],
  shy: ['Sound bashful and soft: "Um... well..."', 0.95, 1.05],
  caring: ['Speak warmly and affectionately, like a close friend.', 0.95, 1],
  whisper: ['Keep it hushed and very short, like sharing a secret.', 0.9, 0.95],
};

// Words people use for each act, in English, Hinglish and Hindi.
const WORDS: Record<string, string> = {
  giggle: 'giggl(?:e|es|ing)',
  laugh: 'laugh(?:ing)?|hanso|haso|hans ke dikhao|हंसो|हँसो|हंस के दिखाओ',
  smile: 'smil(?:e|ing)|muskura?o|muskura do|मुस्कुराओ',
  sigh: 'sigh(?:ing)?',
  cry: 'cry(?:ing)?|ro ke dikhao|रो के दिखाओ',
  whisper: 'whisper(?:ing)?',
};
const MOODS: Record<string, string> = {
  happy: 'happy|happily|cheerful',
  excited: 'excited|excitedly',
  sad: 'sad|sadly',
  angry: 'angry|angrily',
  surprised: 'surprised',
  scared: 'scared|nervous',
  shy: 'shy|shyly',
  caring: 'caring|loving|lovingly|sweet|sweetly|cute|cutely',
};

const POLITE =
  '(?:(?:hey|ok|okay|sol|please|pls|plz|now|just|zara|thoda|ek baar|ek bar|phir se)[ ,]+)*';
const LEAD =
  '(?:(?:(?:can|could|will|would) you|i want you to|let me hear(?: you| your| a)?|show me(?: a| your| how you)?|do|give me)[ ]+(?:(?:please|pls|plz|also)[ ]+)?)?';
const END =
  '(?:[ ]+(?:a little|a bit|for me|to me|with me|now|again|once|out loud|please|pls|plz|sol|like (?:a |an )?\\w+))*[ ]*[.!?]*\\s*$';
const TAIL = `(?:[ ]+(?:karo|kar do|karke dikhao|do na|na))?${END}`;

// The whole message must be the request, so "why do we laugh?" is answered.
const commands = Object.entries(WORDS).map(([act, words]) => ({
  act,
  pattern: new RegExp(
    `^\\s*${POLITE}${LEAD}(?:(?:a|an|little|cute|soft|big)[ ]+)*(?:${words})${TAIL}`,
    'i',
  ),
}));
// The mood must follow the verb closely and end the message.
const moods = Object.entries(MOODS).map(([act, words]) => {
  const plain = `(?:be|act|sound)[ ]+(?:(?:more|very|really|so|a bit|a little)[ ]+)?(?:${words})`;
  const spoken = `(?:talk|speak|say|reply|answer)(?:[ ]+(?:to me|with me|it|that|this|something|"[^"]{1,60}"))?[ ]+(?:in (?:a |an )?(?:(?:very|more) )?(?:${words})[ ]+(?:voice|tone|way|mood|manner)|(?:${words}))`;
  return {
    act,
    pattern: new RegExp(
      `^\\s*${POLITE}(?:(?:can|could|will|would) you[ ]+(?:(?:please|pls|plz)[ ]+)?)?(?:${plain}|${spoken})${END}`,
      'i',
    ),
  };
});

export const detectPerformance = (text: string): Performance | null => {
  // Emoji around a request do not change it.
  const plain = text.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').trim();
  const found = [...commands, ...moods].find(c => c.pattern.test(plain));
  if (!found) {
    return null;
  }
  const [how, speed, pitch] = ACTS[found.act]!;
  return {
    act: found.act,
    directive: `The user is asking you to perform "${found.act}" right now, as friendly play. Do it yourself. Do not explain, define or teach it, and do not say you are an AI that cannot. ${how} Reply in one to three short sentences in the user's language.`,
    delivery: {speed, pitch, sayLaughs: true},
  };
};
