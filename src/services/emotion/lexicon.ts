/** English, Hinglish and Hindi cues. A cue is a hint, not proof. */
import type {EmotionCategory} from './types';

// Whole words only, for Latin and Devanagari text.
const word = (source: string) =>
  new RegExp(`(?<![\\p{L}\\p{M}])(?:${source})(?![\\p{L}\\p{M}])`, 'iu');

export const LEXICON: ReadonlyArray<[string, EmotionCategory, RegExp]> = [
  ['happiness', 'positive', word(String.raw`happy|glad|khush|खुश`)],
  ['joy', 'positive', word(String.raw`joy|joyful|delighted|over the moon`)],
  [
    'excitement',
    'positive',
    word(String.raw`excited|can't wait|got the job|amazing news|thrilled`),
  ],
  [
    'love',
    'positive',
    word(String.raw`i love (him|her|them|you)|in love|pyaar|प्यार`),
  ],
  ['affection', 'positive', word(String.raw`fond of|adore|miss you lots`)],
  [
    'gratitude',
    'positive',
    word(String.raw`thank you|thanks|grateful|shukriya|dhanyavaad|धन्यवाद`),
  ],
  ['hope', 'positive', word(String.raw`hope|hopeful|hoping|umeed|उम्मीद`)],
  ['pride', 'positive', word(String.raw`proud|garv|गर्व`)],
  [
    'confidence',
    'positive',
    word(String.raw`confident|i can do (this|it)|i've got this`),
  ],
  [
    'relief',
    'positive',
    word(String.raw`relieved|finally (done|over|fixed)|phew|chain mila`),
  ],
  [
    'satisfaction',
    'positive',
    word(String.raw`satisfied|worked at last|well done`),
  ],
  [
    'curiosity',
    'positive',
    word(String.raw`curious|i wonder|how does|why does`),
  ],
  ['amusement', 'positive', word(String.raw`haha\w*|lol|funny|hilarious|😂`)],
  ['inspiration', 'positive', word(String.raw`inspired|inspiring|motivated`)],
  [
    'optimism',
    'positive',
    word(String.raw`optimistic|things will (work|get better)|looking forward`),
  ],
  [
    'contentment',
    'positive',
    word(String.raw`content with|at peace|sukoon|सुकून`),
  ],
  [
    'weeping',
    'negative',
    word(
      String.raw`(can'?t|cannot|couldn'?t) stop crying|haven'?t stopped crying|i('m| am| was| have been|'ve been) (crying|sobbing)|i cried|in tears|heartbroken|ro rahi? h(u|oo)n?|रो रह[ीा]`,
    ),
  ],
  [
    'sadness',
    'negative',
    word(
      String.raw`sad|unhappy|feeling (pretty |really |so |very )?(down|low)|dukhi|udaas|mood off|i failed|rejected|lost my|i'?ll miss|miss (him|her|them|everyone)|दुखी|उदास`,
    ),
  ],
  ['anger', 'negative', word(String.raw`angry|furious|mad at|gussa|गुस्सा`)],
  [
    'frustration',
    'negative',
    word(
      String.raw`frustrat\w*|fed up|not working|nothing is working|tired of this|useless|pareshan|bakwas|परेशान`,
    ),
  ],
  ['irritation', 'negative', word(String.raw`annoy\w*|irritat\w*`)],
  [
    'disappointment',
    'negative',
    word(String.raw`disappointed|let down|expected better`),
  ],
  ['fear', 'negative', word(String.raw`afraid|scared|fear|terrified|darr|डर`)],
  [
    'anxiety',
    'negative',
    word(String.raw`anxious|nervous|worried|worry|ghabrahat|chinta|चिंता`),
  ],
  [
    'stress',
    'negative',
    word(String.raw`stressed|stress|tension|pressure|तनाव`),
  ],
  ['loneliness', 'negative', word(String.raw`lonely|all alone|akela|अकेला`)],
  ['jealousy', 'negative', word(String.raw`jealous`)],
  ['guilt', 'negative', word(String.raw`guilty|my fault`)],
  ['shame', 'negative', word(String.raw`ashamed|sharm aati`)],
  [
    'regret',
    'negative',
    word(String.raw`regret|i shouldn'?t have|wish i (had|hadn'?t)`),
  ],
  [
    'grief',
    'negative',
    word(String.raw`passed away|died|funeral|mourning|guzar gaye`),
  ],
  [
    'hopelessness',
    'negative',
    word(String.raw`hopeless|no point|koi umeed nahi`),
  ],
  ['resentment', 'negative', word(String.raw`resent\w*|never forgive`)],
  ['envy', 'negative', word(String.raw`envy|envious`)],
  [
    'despair',
    'negative',
    word(String.raw`despair|can'?t go on|give up on everything`),
  ],
  ['empathy', 'social', word(String.raw`i feel for (him|her|them)`)],
  ['sympathy', 'social', word(String.raw`feel sorry for|poor (him|her|thing)`)],
  ['compassion', 'social', word(String.raw`want to help (him|her|them)`)],
  ['trust', 'social', word(String.raw`i trust|bharosa`)],
  ['admiration', 'social', word(String.raw`admire|look up to`)],
  ['respect', 'social', word(String.raw`respect|izzat`)],
  ['embarrassment', 'social', word(String.raw`embarrass\w*`)],
  ['awkwardness', 'social', word(String.raw`awkward`)],
  ['shyness', 'social', word(String.raw`shy|sharmila`)],
  ['belonging', 'social', word(String.raw`belong|part of the (team|family)`)],
  ['rejection', 'social', word(String.raw`rejected me|left me out|ignored me`)],
  ['appreciation', 'social', word(String.raw`appreciate`)],
  [
    'social anxiety',
    'social',
    word(String.raw`scared to talk|nervous around people`),
  ],
  [
    'confusion',
    'cognitive',
    word(
      String.raw`confus\w*|don'?t understand|not clear|samajh nahi|समझ नहीं`,
    ),
  ],
  [
    'uncertainty',
    'cognitive',
    word(String.raw`not sure|unsure|maybe|can'?t decide|pata nahi|पता नहीं`),
  ],
  ['surprise', 'cognitive', word(String.raw`surprised|wow|oh my god|arre wah`)],
  [
    'disbelief',
    'cognitive',
    word(String.raw`can'?t believe|unbelievable|no way`),
  ],
  [
    'interest',
    'cognitive',
    word(String.raw`interested|tell me more|sounds interesting`),
  ],
  ['concentration', 'cognitive', word(String.raw`focus|concentrat\w*`)],
  ['boredom', 'cognitive', word(String.raw`bored|boring|bore ho`)],
  ['doubt', 'cognitive', word(String.raw`doubt|shak hai`)],
  [
    'realization',
    'cognitive',
    word(String.raw`i realis?ze\w*|now i get it|samajh aa gaya`),
  ],
  ['wonder', 'cognitive', word(String.raw`awestruck|magical|wonderful world`)],
  [
    'suspicion',
    'cognitive',
    word(String.raw`suspicious|fishy|something is off`),
  ],
  [
    'anticipation',
    'cognitive',
    word(String.raw`waiting for|tomorrow is the|about to start`),
  ],
  [
    'nostalgia',
    'complex',
    word(
      String.raw`nostalg\w*|those days|childhood|purane din|leaving|miss everyone`,
    ),
  ],
  ['bittersweet', 'complex', word(String.raw`bittersweet`)],
  ['overwhelm', 'complex', word(String.raw`overwhelm\w*|too much to handle`)],
  [
    'emotional exhaustion',
    'complex',
    word(String.raw`exhausted|drained|burnt? out|thak gaya|thak gayi|थक`),
  ],
  [
    'vulnerability',
    'complex',
    word(String.raw`hard for me to say|never told anyone`),
  ],
  ['insecurity', 'complex', word(String.raw`insecure|not good enough`)],
  ['longing', 'complex', word(String.raw`longing|yearn\w*`)],
  ['homesickness', 'complex', word(String.raw`homesick|ghar ki yaad`)],
  ['calmness', 'neutral', word(String.raw`calm|shaant|शांत`)],
  ['relaxation', 'neutral', word(String.raw`relaxed|relaxing`)],
  ['mindfulness', 'neutral', word(String.raw`mindful|meditat\w*`)],
  ['patience', 'neutral', word(String.raw`patient|no hurry`)],
  [
    'indifference',
    'neutral',
    word(String.raw`don'?t care|whatever|farak nahi`),
  ],
  [
    'emotional stability',
    'neutral',
    word(String.raw`doing fine now|feeling balanced`),
  ],
  ['reflectiveness', 'neutral', word(String.raw`been thinking|looking back`)],
  [
    'playfulness',
    'conversational',
    word(String.raw`let'?s play|too serious|masti`),
  ],
  [
    'sarcasm',
    'conversational',
    word(String.raw`yeah right|oh great|just great|wow,? thanks a lot`),
  ],
  [
    'humour',
    'conversational',
    word(String.raw`joke|make me laugh|mazak|मज़ाक`),
  ],
  ['teasing', 'conversational', word(String.raw`teasing|just kidding`)],
  ['enthusiasm', 'conversational', word(String.raw`let'?s go|so pumped`)],
  [
    'friendliness',
    'conversational',
    word(String.raw`how are you|kaise ho|good (morning|evening)`),
  ],
  [
    'seriousness',
    'conversational',
    word(String.raw`seriously|serious question|important matter`),
  ],
  [
    'reassurance',
    'conversational',
    word(String.raw`tell me it'?s ok|reassure me`),
  ],
  ['warmth', 'conversational', word(String.raw`take care|good night`)],
  [
    'affectionate conversation',
    'conversational',
    word(String.raw`my dear|meri jaan`),
  ],
  [
    'professional politeness',
    'conversational',
    word(String.raw`dear sir|kind regards|dear madam`),
  ],
];
