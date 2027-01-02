/**
 * Written laughter and sighs become sounds. Supertonic 3 performs <laugh> and
 * <sigh>; other voices cannot, so the words are left out instead of being read.
 * Text without any of these passes through exactly as it was.
 */
import type {StreamingHandle} from '../tts/types';

// A cue such as *giggles and blushes*, [chuckles] or (sighs). Only known
// action words, so *very*, (DNS) and [1] are still read.
const HOW = '(?:\\w+ly|out loud|a little|a bit)';
const cue = (verbs: string) => {
  const body = `(?:${HOW} )?(?:${verbs})(?: ${HOW})?`;
  // Asterisks mark actions, so any short ending is part of the cue.
  const starred = `(?<!\\*)\\*(?!\\*)(?:${HOW} )?(?:${verbs})\\b[^*\\n]{0,30}\\*(?!\\*)`;
  return `${starred}|\\[${body}\\]|\\(${body}\\)`;
};
const LAUGH_VERBS =
  'laughs?|laughing|giggles?|giggling|chuckles?|chuckling|snickers?';
const SIGH_VERBS =
  'sighs?|sighing|cries|crying|sobs?|sobbing|sniffles?|sniffling';
const LAUGH_CUES = new RegExp(`(?:${cue(LAUGH_VERBS)}|<laugh>)[!.,…]*`, 'giu');
const LAUGH_WORDS =
  /(?:\b(?:(?:ha){2,}h?|(?:he){2,}|ha(?:[ -]ha)+|he(?:[ -]he)+|hah|lol)\b|(?:हा){2,}|(?:हे){2,}|हा हा(?: हा)*|[😂🤣😆])[!.,…]*/giu;
const SIGHING = new RegExp(
  `(?:${cue(SIGH_VERBS)}|<sigh>|\\bhaa+h\\b)[.,…]*`,
  'giu',
);
// Mood tags such as [excited] or `[sad]`. Only known words, so other
// bracketed text is still read.
const tag = (words: string) =>
  new RegExp(`\`?\\[(?:${words})(?: tone)?\\]\`?(?!\\()`, 'gi');
const LAUGH_TAG = tag(
  'laugh|laughs|laughing|chuckle|chuckles|chuckling|giggle|giggles|audience laughter',
);
const SIGH_TAG = tag('sigh|sighs|sad');
const SILENT_TAG = tag(
  'excited|happy|delight|cheerful|playful|warm|gentle|soft|calm|surprised|shocked|angry|whisper|whisper in small voice|pause|short pause|emphasis|inhale|exhale|tsk|singing|interrupting|volume up|volume down|echo|low volume|low voice|screaming|shouting|loud|with strong accent|clearing throat|panting|moaning',
);
const STAGE = new RegExp(
  cue(
    'smiles?|smiling|grins?|grinning|pauses?|winks?|nods?|shrugs?|gasps?|whispers?|blushes|blushing|pouts?|hugs?|clears throat|takes a (?:deep )?breath',
  ),
  'giu',
);
const SAD_OPENING =
  /^\s*(?:oh no\b|oh,? i'?m (?:so |really )?sorry|i'?m (?:so |really )?sorry to hear|that(?:'s| is) (?:really |so )?(?:sad|hard|tough|rough)|अरे नहीं|ओह)/iu;

export const toExpressive = (
  text: string,
  canPerform: boolean,
  opening = true,
  sayLaughs = false,
): string => {
  const spoken = text
    .replace(LAUGH_TAG, canPerform ? '<laugh>' : '')
    .replace(SIGH_TAG, canPerform ? '<sigh>' : '')
    .replace(SILENT_TAG, '')
    .replace(LAUGH_CUES, canPerform ? '<laugh>' : '')
    .replace(LAUGH_WORDS, m => (canPerform ? '<laugh>' : sayLaughs ? m : ''))
    .replace(SIGHING, canPerform ? '<sigh>' : '')
    .replace(STAGE, '')
    .replace(/<laugh>(?:\s*<laugh>)+/g, '<laugh>')
    .replace(/\be\.g\./gi, 'for example')
    .replace(/\bi\.e\./gi, 'that is')
    .replace(
      /https?:\/\/(?:www\.)?([^\s/)]+)[^\s)]*?(?=[.,!?]?(?:\s|$))/g,
      'a link to $1',
    );
  return canPerform && opening && SAD_OPENING.test(spoken)
    ? `<sigh> ${spoken}`
    : spoken;
};

// The end of a streamed piece that may still grow into something to replace.
const UNFINISHED =
  /(?:(?<![^\s"'(])\*[^*\n]{0,50}\*?|\([a-z ]{0,30}\)?|`?\[[a-z ]{0,30}\]?`?|`|(?<![\p{L}])(?:(?:ha|he)(?:h?[ -]?(?:ha|he))*h?|haa+h?[.…]*|h|lol?|e\.(?:g\.?)?|i\.(?:e\.?)?)[!.,… -]*|(?:हा|हे)(?: ?(?:हा|हे))*[!.,… ]*|https?:\/\/\S*)$/iu;
const MAYBE_SAD =
  /^\s*(?:o|oh\b[^.!?]{0,24}|i'm so[^.!?]{0,20}|that's[^.!?]{0,14})$/iu;

// A reply that stops in the middle of a cue.
const CUT_OFF =
  /(?:\*|\[|\()(?:lau|gig|chu|sig|smi|cri|cry|sob|snif|blu)[a-z ]*$/i;

export const expressiveStream = (
  handle: StreamingHandle,
  canPerform: boolean,
  sayLaughs = false,
): StreamingHandle => {
  let held = '';
  let opening = true;

  const emit = (piece: string) => {
    if (!piece) {
      return;
    }
    const spoken = toExpressive(piece, canPerform, opening, sayLaughs);
    opening = false;
    if (spoken) {
      handle.appendText(spoken);
    }
  };

  return {
    appendText: chunk => {
      held += chunk;
      if (canPerform && opening && MAYBE_SAD.test(held)) {
        return;
      }
      const tail = UNFINISHED.exec(held);
      const cut = tail ? tail.index : held.length;
      emit(held.slice(0, cut));
      held = held.slice(cut);
    },
    finalize: () => {
      emit(held.replace(CUT_OFF, ''));
      held = '';
      return handle.finalize();
    },
    cancel: () => {
      held = '';
      return handle.cancel();
    },
  };
};
