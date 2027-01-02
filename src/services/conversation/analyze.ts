/**
 * Light, offline hints about a message: language, likely mood and purpose.
 * These are guesses from words, never a diagnosis, and are not stored.
 */
import {analyzeEmotion} from '../emotion/engine';

import {normalize} from './language';

export type Language = 'english' | 'hindi' | 'hinglish';
export type Mood =
  | 'happy'
  | 'sad'
  | 'frustrated'
  | 'anxious'
  | 'confused'
  | 'playful'
  | 'unsure'
  | 'neutral';

export interface Reading {
  language: Language;
  mood: Mood;
  /** 0 to 1. Low values are treated as neutral. */
  confidence: number;
  correction: boolean;
  wantsDetail: boolean;
}

const HINGLISH =
  /\b(hai|hain|nahi|nahin|kya|kaise|kaisa|mera|meri|mujhe|aap|tum|aaj|kal|karo|karna|tha|thi|raha|rahi|accha|theek|yaar|bhai|kyun|kyu)\b/gi;

// The broad mood, from the emotion engine's finer reading.
const MOOD_OF: Record<string, Mood> = {
  happiness: 'happy',
  joy: 'happy',
  excitement: 'happy',
  sadness: 'sad',
  grief: 'sad',
  loneliness: 'sad',
  frustration: 'frustrated',
  irritation: 'frustrated',
  anger: 'frustrated',
  sarcasm: 'frustrated',
  fear: 'anxious',
  anxiety: 'anxious',
  stress: 'anxious',
  confusion: 'confused',
  amusement: 'playful',
  humour: 'playful',
  playfulness: 'playful',
  uncertainty: 'unsure',
};

export const detectLanguage = (text: string): Language => {
  if (/[\u0900-\u097F]/.test(text)) {
    return /[a-z]{3,}/i.test(text) ? 'hinglish' : 'hindi';
  }
  return (normalize(text).match(HINGLISH)?.length ?? 0) >= 2
    ? 'hinglish'
    : 'english';
};

export const analyze = (text: string, previous: string[] = []): Reading => {
  const emotion = analyzeEmotion(text, previous);
  const mood = MOOD_OF[emotion.primaryEmotion?.emotion ?? ''] ?? 'neutral';
  const confidence = mood === 'neutral' ? 0 : emotion.confidence;
  return {
    language: detectLanguage(text),
    mood,
    confidence,
    correction: /^(no\b|galat|not that|i meant|actually|nahi[, ]|wait)/i.test(
      text.trim(),
    ),
    wantsDetail: /\b(explain|in detail|step by step|samjhao|vistaar)\b/i.test(
      text,
    ),
  };
};
