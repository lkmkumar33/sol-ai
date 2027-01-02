/**
 * Reads the likely emotional tone of a message from its words and the recent
 * turns of the same chat. It keeps nothing and diagnoses nothing.
 */
import {normalize} from '../conversation/language';
import {LEXICON} from './lexicon';
import type {EmotionAnalysis, EmotionSignal} from './types';

const POSITIVE = new Set(
  'happiness joy excitement love affection gratitude hope pride confidence relief satisfaction amusement inspiration optimism contentment'.split(
    ' ',
  ),
);
const HEAVY = new Set(
  'weeping sadness anger frustration fear anxiety stress loneliness guilt shame regret grief hopelessness despair overwhelm rejection insecurity'
    .split(' ')
    .concat('emotional exhaustion'),
);

const CRISIS =
  /\b(suicid\w*|kill (myself|me)|end (my life|it all)|want to die|don'?t want to live|hurt myself|self[- ]harm|marna chahta|marna chahti|jeena nahi)\b|आत्महत्या|मरना चाहत|जीना नहीं/i;
const NO_FEELINGS =
  /\b(don'?t (want to )?talk about (it|my feelings)|no emotional (talk|stuff)|just (give me the )?(answer|facts)|stop asking how i feel)\b/i;
const NEGATED =
  /(?:\b(?:not|never|no longer|isn'?t|wasn'?t|don'?t feel|am not|i'm not)\s+(?:\w+\s+)?)$/i;
const FINE =
  /\b(i'?m (fine|ok(ay)?)|it'?s (fine|ok(ay)?)|theek h(u|oon|ai))\b/i;

const clamp = (n: number) =>
  Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;

const signals = (text: string): EmotionSignal[] => {
  let level = 0.5;
  if (/\b(very|so|really|extremely|too|bahut|bohot)\b|बहुत/i.test(text)) {
    level += 0.2;
  }
  if (/!/.test(text) || /\b[A-Z]{4,}\b/.test(text)) {
    level += 0.15;
  }
  if (/\b(a bit|a little|slightly|thoda)\b|थोड़ा/i.test(text)) {
    level -= 0.2;
  }
  const stated = /\b(i am|i'm|i feel|feeling|main|mujhe)\b|मैं|मुझे/i.test(
    text,
  );
  const tidy = normalize(text);
  const found: EmotionSignal[] = [];
  for (const [emotion, category, pattern] of LEXICON) {
    const match = pattern.exec(tidy);
    if (match && !NEGATED.test(tidy.slice(0, match.index))) {
      found.push({
        emotion,
        category,
        intensity: clamp(level),
        confidence: stated ? 0.85 : 0.65,
      });
    }
  }
  // Distress leads, then good news, then the rest.
  const weight = (s: EmotionSignal) =>
    HEAVY.has(s.emotion) ? 2 : POSITIVE.has(s.emotion) ? 1 : 0;
  return found.sort((a, b) => weight(b) - weight(a));
};

const valence = (list: EmotionSignal[]): number =>
  list.reduce(
    (sum, s) =>
      sum + (POSITIVE.has(s.emotion) ? 1 : 0) - (HEAVY.has(s.emotion) ? 1 : 0),
    0,
  );

export const analyzeEmotion = (
  text: string,
  previous: string[] = [],
): EmotionAnalysis => {
  const recent = previous.slice(-3).map(signals);
  const earlier = [...recent].reverse().find(list => list.length) ?? [];
  let found = signals(text);
  let needsClarification = false;
  // "I'm fine" after bad news is not proof of anything.
  if (!found.length && FINE.test(text) && valence(earlier) < 0) {
    found = [{...earlier[0]!, intensity: 0.4, confidence: 0.5}];
    needsClarification = true;
  }
  const [primary = null, ...rest] = found;
  const now = valence(found);
  const before = valence(earlier);
  const emotionalTrend = !earlier.length
    ? 'unknown'
    : !found.length
      ? 'unknown'
      : now > 0 && before < 0
        ? 'improving'
        : now < 0 && before >= 0
          ? 'declining'
          : primary!.emotion === earlier[0]!.emotion
            ? 'stable'
            : 'changing';
  return {
    primaryEmotion: primary,
    secondaryEmotions: rest.slice(0, 3),
    mixedEmotions: rest.length > 0,
    overallIntensity: primary?.intensity ?? 0,
    confidence: primary?.confidence ?? 0,
    emotionalTrend,
    needsClarification,
    crisis: CRISIS.test(text),
    noFeelingsTalk: [...previous.slice(-6), text].some(t =>
      NO_FEELINGS.test(t),
    ),
  };
};

export const isHeavy = (a: EmotionAnalysis): boolean =>
  a.crisis ||
  [a.primaryEmotion, ...a.secondaryEmotions].some(
    s => s !== null && HEAVY.has(s.emotion),
  );
