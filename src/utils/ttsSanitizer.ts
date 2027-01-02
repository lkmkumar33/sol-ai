/** One place that turns a reply into what the voice should say and how. */
import {toExpressive} from '../services/conversation/expression';
import {toSpokenText} from '../services/conversation/speechText';
import {analyzeEmotion} from '../services/emotion/engine';

export type SpeechEmotion = 'happy' | 'sad' | 'neutral';
export type SoundEffect = 'laugh' | 'sigh';

export interface PreparedSpeech {
  text: string;
  emotion: SpeechEmotion;
  soundEffect?: SoundEffect;
}

const LAUGH =
  /[*[(][^*\])\n]{0,20}\b(laugh|giggl|chuckl)|\b(haha\w*|hehe\w*|lol)\b|😂|🤣|हाहा/i;
const SIGH = /[*[(][^*\])\n]{0,20}\bsigh/i;
const SAD = new Set(
  'weeping sadness grief loneliness despair hopelessness disappointment regret'.split(
    ' ',
  ),
);
const HAPPY = new Set(
  'happiness joy excitement amusement relief pride gratitude'.split(' '),
);

export const prepareTextForSpeech = (
  rawText: string,
  {performTags = false}: {performTags?: boolean} = {},
): PreparedSpeech => {
  // Read the cues before they are removed.
  const soundEffect: SoundEffect | undefined = LAUGH.test(rawText)
    ? 'laugh'
    : SIGH.test(rawText)
      ? 'sigh'
      : undefined;
  const found = analyzeEmotion(rawText).primaryEmotion?.emotion ?? '';
  const emotion: SpeechEmotion =
    SAD.has(found) || /^\s*oh no\b/i.test(rawText) || soundEffect === 'sigh'
      ? 'sad'
      : HAPPY.has(found) || soundEffect === 'laugh'
        ? 'happy'
        : 'neutral';
  const text = toSpokenText(toExpressive(rawText, performTags))
    // Markdown left over; <laugh> and <sigh> keep their brackets.
    .replace(/[#_`~*]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
  return soundEffect ? {text, emotion, soundEffect} : {text, emotion};
};

// Small changes only, inside what Android and iOS accept.
const clamp = (n: number) => Math.min(1.1, Math.max(0.9, n));

export const toneFor = (
  emotion: SpeechEmotion,
): {rate?: number; pitch?: number} =>
  emotion === 'happy'
    ? {rate: clamp(1.05), pitch: clamp(1.08)}
    : emotion === 'sad'
      ? {rate: clamp(0.92), pitch: clamp(0.94)}
      : {};

/**
 * Optional recorded laugh or sigh. No audio files ship with the app, so this
 * does nothing until a player is registered.
 */
type Player = (effect: SoundEffect) => Promise<void> | void;
let player: Player | null = null;
export const registerSoundEffectPlayer = (next: Player | null): void => {
  player = next;
};
export const playSoundEffect = async (effect?: SoundEffect): Promise<void> => {
  if (!effect || !player) {
    return;
  }
  try {
    await player(effect);
  } catch (error) {
    console.warn('[tts] sound effect failed:', error);
  }
};
