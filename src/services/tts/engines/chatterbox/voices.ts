import type {Voice} from '../../types';

export const CHATTERBOX_MY_VOICE: Voice = {
  id: 'mine',
  name: 'My voice',
  engine: 'chatterbox',
};

/**
 * Chatterbox Multilingual ships one built-in voice in its codec file. The
 * language is picked per sentence from the text, so one row covers both.
 */
export const CHATTERBOX_VOICES: Voice[] = [
  {id: 'default', name: 'Chatterbox (English + Hindi)', engine: 'chatterbox'},
];
