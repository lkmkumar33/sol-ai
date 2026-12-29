// Written and checked by hand, so the app never marks a right answer wrong.

export interface Word {
  word: string;
  type: string;
  meaning: string;
  hindi: string;
  example: string;
}

export interface Question {
  question: string;
  options: string[];
  answer: number;
  why: string;
}

export const WORDS: Word[] = [
  {
    word: 'ambitious',
    type: 'adjective',
    meaning: 'wanting very much to succeed',
    hindi: 'महत्वाकांक्षी',
    example: 'She is ambitious and works hard.',
  },
  {
    word: 'friendly',
    type: 'adjective',
    meaning: 'kind and easy to talk to',
    hindi: 'मिलनसार',
    example: 'Our new neighbour is friendly.',
  },
  {
    word: 'progress',
    type: 'noun',
    meaning: 'movement forward',
    hindi: 'प्रगति',
    example: 'You are making good progress.',
  },
  {
    word: 'improve',
    type: 'verb',
    meaning: 'to become better',
    hindi: 'सुधारना',
    example: 'I want to improve my English.',
  },
  {
    word: 'borrow',
    type: 'verb',
    meaning: 'to take and give back later',
    hindi: 'उधार लेना',
    example: 'Can I borrow your pen?',
  },
  {
    word: 'lend',
    type: 'verb',
    meaning: 'to give for a short time',
    hindi: 'उधार देना',
    example: 'Please lend me your book.',
  },
  {
    word: 'arrive',
    type: 'verb',
    meaning: 'to reach a place',
    hindi: 'पहुँचना',
    example: 'The train will arrive at five.',
  },
  {
    word: 'honest',
    type: 'adjective',
    meaning: 'telling the truth',
    hindi: 'ईमानदार',
    example: 'He is an honest man.',
  },
  {
    word: 'decide',
    type: 'verb',
    meaning: 'to choose after thinking',
    hindi: 'निर्णय लेना',
    example: 'We must decide today.',
  },
  {
    word: 'crowded',
    type: 'adjective',
    meaning: 'full of people',
    hindi: 'भीड़-भाड़ वाला',
    example: 'The market is crowded.',
  },
  {
    word: 'explain',
    type: 'verb',
    meaning: 'to make something clear',
    hindi: 'समझाना',
    example: 'Can you explain this word?',
  },
  {
    word: 'patient',
    type: 'adjective',
    meaning: 'able to wait calmly',
    hindi: 'धैर्यवान',
    example: 'A good teacher is patient.',
  },
  {
    word: 'schedule',
    type: 'noun',
    meaning: 'a plan with times',
    hindi: 'समय-सारणी',
    example: 'What is your schedule today?',
  },
  {
    word: 'comfortable',
    type: 'adjective',
    meaning: 'feeling relaxed, with no pain',
    hindi: 'आरामदायक',
    example: 'This chair is comfortable.',
  },
  {
    word: 'advice',
    type: 'noun',
    meaning: 'an opinion about what to do',
    hindi: 'सलाह',
    example: 'She gave me good advice.',
  },
  {
    word: 'receive',
    type: 'verb',
    meaning: 'to get something',
    hindi: 'प्राप्त करना',
    example: 'Did you receive my message?',
  },
  {
    word: 'curious',
    type: 'adjective',
    meaning: 'wanting to know',
    hindi: 'जिज्ञासु',
    example: 'Children are very curious.',
  },
  {
    word: 'repair',
    type: 'verb',
    meaning: 'to fix something broken',
    hindi: 'मरम्मत करना',
    example: 'He can repair the printer.',
  },
  {
    word: 'essential',
    type: 'adjective',
    meaning: 'very necessary',
    hindi: 'आवश्यक',
    example: 'Water is essential for life.',
  },
  {
    word: 'invite',
    type: 'verb',
    meaning: 'to ask someone to come',
    hindi: 'आमंत्रित करना',
    example: 'I will invite my friends.',
  },
  {
    word: 'nervous',
    type: 'adjective',
    meaning: 'worried or a little afraid',
    hindi: 'घबराया हुआ',
    example: 'I feel nervous before interviews.',
  },
  {
    word: 'quickly',
    type: 'adverb',
    meaning: 'in a fast way',
    hindi: 'जल्दी से',
    example: 'Please come quickly.',
  },
  {
    word: 'succeed',
    type: 'verb',
    meaning: 'to reach your goal',
    hindi: 'सफल होना',
    example: 'You can succeed with practice.',
  },
  {
    word: 'available',
    type: 'adjective',
    meaning: 'free to use or meet',
    hindi: 'उपलब्ध',
    example: 'Are you available on Monday?',
  },
];

export const QUESTIONS: Question[] = [
  {
    question: 'He ___ to school every day.',
    options: ['go', 'goes', 'going'],
    answer: 1,
    why: 'With he, she or it, add -s or -es.',
  },
  {
    question: 'I ___ a student.',
    options: ['am', 'is', 'are'],
    answer: 0,
    why: 'Use "am" with "I".',
  },
  {
    question: 'They ___ playing now.',
    options: ['is', 'am', 'are'],
    answer: 2,
    why: 'Use "are" with "they".',
  },
  {
    question: 'She has ___ apple.',
    options: ['a', 'an', 'two'],
    answer: 1,
    why: 'Use "an" before a vowel sound.',
  },
  {
    question: 'We ___ to the market yesterday.',
    options: ['go', 'went', 'gone'],
    answer: 1,
    why: '"Yesterday" needs the past tense.',
  },
  {
    question: 'I will call you ___ Monday.',
    options: ['in', 'at', 'on'],
    answer: 2,
    why: 'Use "on" with days.',
  },
  {
    question: "The class starts ___ 9 o'clock.",
    options: ['at', 'on', 'in'],
    answer: 0,
    why: 'Use "at" with clock times.',
  },
  {
    question: 'My birthday is ___ June.',
    options: ['at', 'in', 'on'],
    answer: 1,
    why: 'Use "in" with months.',
  },
  {
    question: 'She can ___ English.',
    options: ['speaks', 'speaking', 'speak'],
    answer: 2,
    why: 'After "can", use the base verb.',
  },
  {
    question: '___ you like tea?',
    options: ['Do', 'Does', 'Is'],
    answer: 0,
    why: 'Use "Do" with "you".',
  },
  {
    question: '___ he live here?',
    options: ['Do', 'Does', 'Is'],
    answer: 1,
    why: 'Use "Does" with he, she or it.',
  },
  {
    question: 'There ___ many books on the table.',
    options: ['is', 'are', 'am'],
    answer: 1,
    why: '"Many books" is plural.',
  },
  {
    question: 'This book is ___ than that one.',
    options: ['good', 'best', 'better'],
    answer: 2,
    why: 'Use "better" to compare two things.',
  },
  {
    question: 'I have lived here ___ 2020.',
    options: ['since', 'for', 'from'],
    answer: 0,
    why: 'Use "since" with a starting point.',
  },
  {
    question: 'I have lived here ___ three years.',
    options: ['since', 'for', 'at'],
    answer: 1,
    why: 'Use "for" with a length of time.',
  },
  {
    question: 'He is ___ honest man.',
    options: ['a', 'an', 'the two'],
    answer: 1,
    why: 'The "h" in "honest" is silent.',
  },
  {
    question: 'We did not ___ the film.',
    options: ['saw', 'seen', 'see'],
    answer: 2,
    why: 'After "did not", use the base verb.',
  },
  {
    question: 'Look! The baby ___.',
    options: ['sleeps', 'is sleeping', 'sleep'],
    answer: 1,
    why: 'It is happening now.',
  },
  {
    question: 'I ___ my homework already.',
    options: ['have done', 'am do', 'has done'],
    answer: 0,
    why: 'Use "have done" with "I".',
  },
  {
    question: 'Please give the pen to ___.',
    options: ['I', 'my', 'me'],
    answer: 2,
    why: 'After "to", use "me".',
  },
  {
    question: '___ is your name?',
    options: ['Who', 'What', 'Which one'],
    answer: 1,
    why: 'We ask "What is your name?"',
  },
  {
    question: 'If it rains, we ___ at home.',
    options: ['stayed', 'will stay', 'staying'],
    answer: 1,
    why: '"If" + present, then "will".',
  },
  {
    question: 'She speaks very ___.',
    options: ['slow', 'slowness', 'slowly'],
    answer: 2,
    why: 'An adverb describes how she speaks.',
  },
  {
    question: 'These ___ my shoes.',
    options: ['are', 'is', 'am'],
    answer: 0,
    why: '"These" is plural.',
  },
  {
    question: 'I am interested ___ music.',
    options: ['on', 'in', 'at'],
    answer: 1,
    why: 'We say "interested in".',
  },
];

export const WORDS_PER_DAY = 8;
export const QUIZ_LENGTH = 10;

const dayNumber = (date: Date): number =>
  Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000,
  );

/** Today's words: the list moves on each day and wraps around. */
export const dailyWords = (date: Date = new Date()): Word[] => {
  const start = (dayNumber(date) * WORDS_PER_DAY) % WORDS.length;
  return Array.from(
    {length: WORDS_PER_DAY},
    (_, i) => WORDS[(start + i) % WORDS.length]!,
  );
};

/** A shuffled set of questions for one quiz. */
export const pickQuestions = (
  random: () => number = Math.random,
): Question[] => {
  const pool = [...QUESTIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, QUIZ_LENGTH);
};
