/** Turns an analysis into hints for any model, and a speaking speed. */
import {isHeavy} from './engine';
import type {EmotionAnalysis} from './types';

export const emotionHints = (a: EmotionAnalysis): string[] => {
  if (a.crisis) {
    return [
      'The message may mean the user is in danger. Be calm and serious, with no humour or laughter. Say you are glad they told you, ask if they are safe right now, and ask them to contact someone they trust. In India they can call Tele-MANAS on 14416 (free, any hour) or 112 in an emergency.',
    ];
  }
  if (a.noFeelingsTalk) {
    return [
      'The user does not want to discuss feelings. Answer the matter itself.',
    ];
  }
  if (!a.primaryEmotion) {
    return [];
  }
  const all = [a.primaryEmotion, ...a.secondaryEmotions];
  // Jokes, sarcasm and the like are ways of talking, not feelings.
  const feelings = all.filter(s => s.category !== 'conversational');
  if (!feelings.length) {
    return [`The tone seems to be ${all[0]!.emotion}. Match it if it fits.`];
  }
  const names = feelings.map(s => s.emotion);
  const hints = [
    names.length > 1
      ? `The message may carry mixed feelings (${names.join(', ')}). Acknowledge more than one side without labelling the user.`
      : `The user may be feeling ${names[0]}. Let that shape your tone without stating it as fact.`,
  ];
  if (a.needsClarification) {
    hints.push('It is unclear how they feel now. Gently ask, once.');
  }
  if (isHeavy(a)) {
    hints.push(
      'Do not joke or laugh. No pep talk and no promises you cannot keep.',
    );
  }
  if (a.emotionalTrend === 'improving') {
    hints.push('Things seem better than earlier in this chat.');
  }
  return hints;
};

export type Delivery = {
  speed: number;
  pitch: number;
  /** Say "hehehe" aloud when the voice cannot make the sound. */
  sayLaughs?: boolean;
};

const LIVELY = ['happiness', 'joy', 'excitement', 'pride', 'relief'];

/** How Sol sounds for this turn. 1 is the normal voice. */
export const deliveryFor = (a: EmotionAnalysis): Delivery => {
  // Crying gets a softer, slower voice than ordinary sadness.
  if (a.primaryEmotion?.emotion === 'weeping') {
    return {speed: 0.85, pitch: 0.9};
  }
  if (isHeavy(a)) {
    return {speed: 0.9, pitch: 0.93};
  }
  const emotion = a.primaryEmotion?.emotion ?? '';
  if (LIVELY.includes(emotion)) {
    return {speed: 1.08, pitch: 1.1};
  }
  if (emotion === 'amusement') {
    return {speed: 1.05, pitch: 1.07};
  }
  return {speed: emotion === 'confusion' ? 0.95 : 1, pitch: 1};
};

export const speedFor = (a: EmotionAnalysis): number => deliveryFor(a).speed;

let reply: Delivery = {speed: 1, pitch: 1};
export const setReplyDelivery = (delivery: Delivery): void => {
  reply = delivery;
};
export const getReplyDelivery = (): Delivery => reply;
