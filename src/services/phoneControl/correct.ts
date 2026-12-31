/** Fixes speech recognition mistakes using the active model. */
import type {Complete} from './agent';

const PROMPT = `You fix speech recognition mistakes in a phone command.
Keep the same language, meaning, names and numbers. Write people's names in English letters.
Do not answer it, explain it or add anything. Reply with the corrected command only.`;

const digits = (text: string) => (text.match(/\d+/g) ?? []).join(',');

/** Returns the original whenever the reply looks like more than a fix. */
export const correctSpeech = async (
  heard: string,
  complete: Complete,
): Promise<string> => {
  try {
    const reply = await complete(PROMPT, heard);
    const fixed = reply
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      .trim()
      .replace(/^["']|["']$/g, '');
    const ratio = fixed.length / heard.length;
    const safe =
      ratio > 0.6 &&
      ratio < 1.5 &&
      !fixed.includes('\n') &&
      digits(fixed) === digits(heard);
    return safe ? fixed : heard;
  } catch {
    return heard;
  }
};
