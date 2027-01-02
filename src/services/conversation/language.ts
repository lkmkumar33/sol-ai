/**
 * Everyday Hinglish, Hindi and internet talk. The language model does the
 * understanding; this tidies spellings and tells it what short expressions
 * can mean, so they are not taken literally.
 */
const VARIANTS: ReadonlyArray<[RegExp, string]> = [
  [/\b(kyaa*|kyu+a)\b/g, 'kya'],
  [/\bhu+aa*\b/g, 'hua'],
  [/\b(y+a*r+|yr+)\b/g, 'yaar'],
  [/\b(nhi|nai|nahin|nhin)\b/g, 'nahi'],
  [/\b(acha+|achha+|accha+)\b/g, 'accha'],
  [/\b(h|hy|hae)\b/g, 'hai'],
  [/\b(kr)\b/g, 'kar'],
  [/\b(rha)\b/g, 'raha'],
  [/\b(rhi)\b/g, 'rahi'],
  [/\b(rhe)\b/g, 'rahe'],
  [/\b(thik|thk)\b/g, 'theek'],
  [/\b(mjhe|muje)\b/g, 'mujhe'],
  [/\b(wht|wat)\b/g, 'what'],
  [/\bhappnd\b/g, 'happened'],
  [/\b(pls|plz)\b/g, 'please'],
  [/\bu\b/g, 'you'],
  [/\bidk\b/g, "i don't know"],
  [/\btbh\b/g, 'to be honest'],
  [/\bbtw\b/g, 'by the way'],
];

export const normalize = (text: string): string =>
  VARIANTS.reduce(
    (out, [pattern, word]) => out.replace(pattern, word),
    text
      .toLowerCase()
      // "huaaaa" and "soooo" keep two of the repeated letter.
      .replace(/(\p{L})\1{2,}/gu, '$1$1')
      .replace(/\s+/g, ' ')
      .trim(),
  );

// Phrases whose meaning depends on the moment: offer readings, never pick one.
const UNCLEAR: ReadonlyArray<[RegExp, string]> = [
  [
    /^(fine|ok fine)[.! ]*$/,
    'agreement, annoyance, disappointment or ending the talk',
  ],
  [
    /^kuch nahi[.! ]*$/,
    'truly nothing, not ready to explain, feeling low or avoiding it',
  ],
  [/\baccha ji\b/, 'agreement, surprise, sarcasm or playful teasing'],
  [
    /\b(rehne do|jaane do|chhodo na|chalo chhodo|koi fayda nahi)\b/,
    'dropping the topic, hurt, or giving up',
  ],
  [
    /\b(theek hai,? jaisa tum chaho|jo hoga dekha jayega|mujhe kya)\b/,
    'acceptance, sulking or not caring',
  ],
  [
    /\btum nahi sam[aj]h?oge\b/,
    'wanting to be understood, or not ready to share',
  ],
  [/\bjao,? (main )?baat nahi\b/, 'playful sulking or real hurt'],
  [
    /\b(tumse na ho payega|bade aaye|bahut smart ban)\b/,
    'friendly teasing or real criticism',
  ],
  [/^whatever[.! ]*$/, 'irritation, indifference or joking'],
];

const SLANG: ReadonlyArray<[RegExp, string]> = [
  [
    /\bscene (kya )?hai\b|\bkya scene\b/,
    '"scene" means plans or what is going on',
  ],
  [/\bchill maar\b/, '"chill maar" means relax'],
  [/\bbindaas\b/, '"bindaas" means carefree or great'],
  [/\b(jhakaas|solid hai|kya mast)\b/, 'this is strong praise'],
  [/\b(bakwaas|faltu)\b/, 'the user finds something useless or nonsense'],
  [
    /\b(dimag mat kha|pakao mat)\b/,
    'the user is asking to stop being pestered',
  ],
  [/\bmood off\b/, '"mood off" means feeling low'],
  [/\bvibe (nahi|off)\b/, 'something does not feel right to the user'],
  [/\bfomo\b/, 'FOMO is fear of missing out'],
  [/\bpov\b/, 'POV introduces a point of view or imagined scene'],
  [/\bcringe\b/, 'cringe means embarrassing to watch'],
  [/\bsavage\b/, 'savage means boldly blunt, usually praise'],
  [/\bslay(ed|ing)?\b/, 'slay means do something brilliantly'],
  [/\blow[- ]?key\b/, 'low-key means somewhat or quietly'],
  [/\bhigh[- ]?key\b/, 'high-key means openly and very much'],
  [/\bno cap\b/, 'no cap means honestly'],
  [/\bit'?s giving\b/, '"it\'s giving" means it has the feel of'],
  [/\bmain character\b/, 'main character energy means acting like the star'],
  [
    /\b(red|green) flag\b/,
    'red or green flag means a warning or good sign in a person',
  ],
  [/\bghost(ed|ing)\b/, 'ghosting means suddenly stopping all replies'],
  [
    /\bbreadcrumb/,
    'breadcrumbing means giving just enough attention to keep someone waiting',
  ],
  [
    /\bsituationship\b/,
    'a situationship is an undefined romantic relationship',
  ],
  [/\bvibe check\b/, 'vibe check asks how things feel'],
  [/\btouch grass\b/, 'touch grass means get offline for a while'],
  [/\brent[- ]free\b/, 'rent-free means unable to stop thinking about it'],
];

export type Intent =
  | 'greeting'
  | 'attention'
  | 'continuing'
  | 'teasing'
  | 'flirting'
  | 'affection'
  | 'support'
  | 'reassurance'
  | 'joking'
  | 'sarcasm'
  | 'complaint'
  | 'disagreement'
  | 'refusal'
  | 'topic-change'
  | 'ending'
  | 'clarification'
  | 'advice'
  | 'news'
  | 'gratitude'
  | 'apology'
  | 'testing';

const INTENTS: ReadonlyArray<[Intent, RegExp]> = [
  [
    'greeting',
    /^(hi|hey|hello|namaste|what'?s up|kya chal raha|aur batao|kya haal)\b/,
  ],
  [
    'attention',
    /\b(suno( na)?|listen|thoda attention|are you there|kahan gayab)\b/,
  ],
  [
    'continuing',
    /^(accha,? phir|haan toh|phir kya|then\??|and then|aage batao)/,
  ],
  [
    'teasing',
    /\b(bade aaye|tumse na ho|pakde gaye|naughty|bahut smart ban|tum bhi na)\b/,
  ],
  ['flirting', /\b(sweetheart|itne cute|aaj bade romantic|you'?re cute)\b/],
  [
    'affection',
    /\b(meri jaan|mere babu|mere bachche|miss (kar|you)|mere saath raho|pyaar se)\b/,
  ],
  [
    'support',
    /\b(mood off|dil nahi lag|mann nahi|achha nahi lag|accha nahi lag|yaad aa rahi|samajhne wala koi nahi|tang aa ga|bas tumse baat)\b/,
  ],
  [
    'reassurance',
    /\b(naraz ho|bhool gaye|pakka\??$|sab theek ho(ga| jayega)|will it be ok)/,
  ],
  ['joking', /\b(joke|mazak|just kidding|haha|lol|lmao)\b/],
  [
    'sarcasm',
    /\b(haan haan,? tum hi sahi|wah,? kya baat|oh great|yeah right)\b/,
  ],
  [
    'complaint',
    /\b(bakwaas|faltu|not working|kaam nahi kar|pareshan|useless)\b/,
  ],
  ['disagreement', /\b(i disagree|galat|aisa nahi hai|that'?s wrong)\b/],
  ['refusal', /\b(nahi karna|nahi karni|rehne do|i won'?t|no thanks)\b/],
  [
    'topic-change',
    /\b(chalo chhodo|anyway|by the way|doosri baat|change the topic)\b/,
  ],
  [
    'ending',
    /\b(bye|good night|chalta hoon|chalti hoon|baad mein baat|talk later)\b/,
  ],
  ['clarification', /^(matlab|what do you mean|samjha nahi|huh)\b/],
  ['advice', /\b(kya karu|kya karoon|what should i|suggest|advice)\b/],
  ['news', /\b(guess what|pata hai|i got|mil gayi|mil gaya|ho gaya mera)\b/],
  [
    'gratitude',
    /\b(thanks|thank you|shukriya|dil khush kar diya|mood bana diya)\b/,
  ],
  ['apology', /\b(sorry|maaf)\b/],
  ['testing', /\b(tum pagal|you'?re (stupid|dumb|crazy)|are you real)\b/],
];

export const detectIntents = (text: string): Intent[] => {
  const tidy = normalize(text);
  return INTENTS.filter(([, pattern]) => pattern.test(tidy)).map(([i]) => i);
};

// Only the intents a model is likely to misjudge need saying.
const HOW: Partial<Record<Intent, string>> = {
  teasing:
    'The user is teasing. Tease back kindly; do not defend yourself formally.',
  flirting:
    'The user is being sweet or flirty. Be warm and light, without overdoing it.',
  affection:
    'The user is being affectionate. Be warm; at most one pet name, and do not act clingy.',
  sarcasm:
    'This may be sarcasm; check the earlier turns before taking it literally.',
  refusal: 'Accept the refusal and leave room to come back to it.',
  ending: 'The user is leaving. Say a short goodbye with no new question.',
  testing: 'The user is poking at you. Answer with good humour, not a lecture.',
};

const SLURRED = /\b(wtf|bakchodi|chutiya|bc|mc)\b/;

export const languageHints = (text: string): string[] => {
  const tidy = normalize(text);
  const hints: string[] = [];
  const unclear = UNCLEAR.find(([pattern]) => pattern.test(tidy));
  if (unclear) {
    hints.push(
      `This short phrase could mean ${unclear[1]}. Judge from the earlier turns; if still unsure, ask lightly.`,
    );
  }
  const meanings = SLANG.filter(([p]) => p.test(tidy)).map(([, m]) => m);
  if (meanings.length) {
    hints.push(`Slang: ${meanings.slice(0, 3).join('; ')}.`);
  }
  for (const intent of detectIntents(text)) {
    if (HOW[intent]) {
      hints.push(HOW[intent]!);
    }
  }
  if (SLURRED.test(tidy)) {
    hints.push('There is rough language. Do not repeat it or scold.');
  }
  return hints.slice(0, 4);
};
