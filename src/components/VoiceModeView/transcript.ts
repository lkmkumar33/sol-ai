import {assistant, derivedText, user} from '../../utils/chat';
import type {MessageType} from '../../utils/types';

export interface VoiceTranscript {
  you: string;
  reply: string;
}

/** Plain words for the voice view: no reasoning blocks or Markdown marks. */
const plain = (text: string): string =>
  text
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/\*\*|__|`/g, '')
    .trim();

/**
 * The latest exchange of this voice session. `messages` is newest first, as the
 * chat store keeps them.
 */
export const latestExchange = (
  messages: readonly MessageType.Any[],
  since: number,
): VoiceTranscript | null => {
  // Replies are `assistant_turn` rows; typed and spoken turns are `text`.
  const recent = messages.filter(message => (message.createdAt ?? 0) >= since);
  const asked = recent.findIndex(
    message => message.author.id === user.id && message.type === 'text',
  );
  if (asked < 0) {
    return null;
  }
  const reply = recent
    .slice(0, asked)
    .filter(message => message.author.id === assistant.id)
    .reverse()
    .map(message => plain(derivedText(message)))
    .filter(Boolean)
    .join('\n\n');
  return {you: derivedText(recent[asked]!).trim(), reply};
};
