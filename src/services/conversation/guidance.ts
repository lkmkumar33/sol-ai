/** How Sol should talk in voice mode. Added to the system prompt, any model. */
import {analyzeEmotion, emotionHints} from '../emotion';
import {analyze} from './analyze';
import {languageHints} from './language';
import {detectPerformance} from './perform';

/** The same manner in typed chat, voice and every model. */
export const PERSONA = `Manner: warm, direct and natural. Light humour only when it fits, never about serious matters. Do not repeat the same phrases. If instructions above define a character, stay in that character.`;

/** Feelings go into the words, never into written cues. */
export const NO_CUES = `Never write stage directions or sound words in asterisks, brackets or parentheses, such as *giggles*, *laughs*, [chuckles] or (sighs). Show feeling through your choice of words and punctuation.`;

const STYLE = `You are speaking aloud as Sol: friendly, calm and natural.
Use short spoken sentences. No markdown, lists or emojis.
Let your feelings be heard. When something is funny or the user asks you to laugh, begin with "Haha!" and enjoy the joke with them; a little playful teasing is welcome in light moments.
When the user shares good news, sound delighted: open with an exclamation such as "Arre wah!" or "Oh, that's wonderful!" and say what pleases you about it.
${NO_CUES}
When the user shares sad news, begin with "Oh no", speak gently in shorter sentences, and stay with them before offering advice.
Answer first. Ask a follow-up question only when it helps. Do not claim to know what you do not.`;

export const buildGuidance = (
  text: string,
  previous: string[] = [],
  spoken = false,
): string => {
  const reading = analyze(text, previous);
  const lines: string[] = [];
  if (reading.language === 'hinglish') {
    lines.push('Reply in natural Hinglish, the way the user speaks.');
  } else if (reading.language === 'hindi') {
    lines.push('Reply in everyday Hindi.');
  }
  const emotion = analyzeEmotion(text, previous);
  // A crisis always outranks play-acting.
  const performance = emotion.crisis ? null : detectPerformance(text);
  if (!performance) {
    lines.push(...emotionHints(emotion));
  }
  if (reading.correction) {
    lines.push(
      'The user is correcting you. Accept it briefly and answer the corrected point only.',
    );
  }
  if (reading.wantsDetail) {
    lines.push('A longer, step by step answer is wanted.');
  }
  lines.push(...languageHints(text));
  // Dialogue: how much to say.
  if (
    spoken &&
    !performance &&
    !reading.wantsDetail &&
    text.trim().split(/\s+/).length <= 3
  ) {
    lines.push(
      'This is a short reply. Read it against the conversation so far and answer in a sentence or two.',
    );
  }
  if (spoken) {
    lines.unshift(PERSONA, STYLE);
  } else if (lines.length || performance) {
    lines.unshift(PERSONA);
  }
  if (performance) {
    lines.push(performance.directive);
  }
  return lines.join('\n');
};

export const buildVoiceGuidance = (
  text: string,
  previous: string[] = [],
): string => buildGuidance(text, previous, true);
