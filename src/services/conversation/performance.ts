/**
 * Acts out mood tags while a reply is spoken. A tag changes speed, pitch or
 * volume until its sentence ends, or becomes a sound or a pause.
 */
import type {StreamingHandle} from '../tts/types';

export type Delivery = {speed?: number; pitch?: number; volume?: number};

const style = (tags: string, d: Delivery) =>
  tags.split('|').map(t => [t, d] as const);

const STYLES = new Map<string, Delivery>([
  ...style('excited|excited tone|delight', {speed: 1.15, pitch: 1.15}),
  ...style('sad', {speed: 0.82, pitch: 0.85, volume: 0.8}),
  ...style('angry', {speed: 1.1, pitch: 0.8, volume: 1}),
  ...style('whisper', {speed: 0.88, volume: 0.3}),
  ...style('low voice', {pitch: 0.75}),
  ...style('low volume|volume down', {volume: 0.45}),
  ...style('loud|shouting|volume up', {pitch: 1.08, volume: 1}),
  ...style('screaming', {speed: 1.15, pitch: 1.35, volume: 1}),
  ...style('surprised|shocked', {speed: 1.08, pitch: 1.3}),
  ...style('emphasis', {speed: 0.85}),
]);

// Sounds only Supertonic can make.
const SOUNDS: Record<string, string> = {
  laughing: '<laugh>',
  'laughing tone': '<laugh>',
  chuckle: '<laugh>',
  chuckling: '<laugh>',
  sigh: '<sigh>',
  inhale: '<breath>',
  exhale: '<breath>',
  panting: '<breath> <breath>',
};
const PAUSES: Record<string, string> = {pause: ' ... ', 'short pause': ', '};
// No voice here can do these, so they are only kept from being read.
const SKIP =
  'tsk|singing|interrupting|echo|audience laughter|with strong accent|clearing throat|moaning';

const WORDS = [
  ...STYLES.keys(),
  ...Object.keys(SOUNDS),
  ...Object.keys(PAUSES),
  ...SKIP.split('|'),
].join('|');
const TOKEN = new RegExp(
  `\`?\\[(${WORDS})\\]\`?(?!\\()|([.!?।]+(?=\\s)|\\n)`,
  'gi',
);
// A tag that is still arriving.
const PARTIAL = /(?:`?\[[a-z ]{0,30}\]?`?|`)$/i;

export const performingStream = (
  open: (delivery: Delivery, after?: Promise<void>) => StreamingHandle,
  canPerform: boolean,
): StreamingHandle => {
  let current = open({});
  let delivery: Delivery = {};
  const all = [current];
  let held = '';
  let dead = false;
  let wanted: Delivery = {};

  const say = (text: string) => {
    if (!text) {
      return;
    }
    if (wanted !== delivery && text.trim()) {
      const done = current.finalize();
      done.catch(() => {});
      current = open(wanted, done);
      all.push(current);
      delivery = wanted;
    }
    current.appendText(text);
  };
  const normal: Delivery = delivery;
  wanted = normal;

  const feed = (text: string) => {
    let from = 0;
    for (const match of text.matchAll(TOKEN)) {
      say(text.slice(from, match.index));
      from = match.index! + match[0].length;
      const name = match[1]?.toLowerCase();
      if (!name) {
        say(match[2]!);
        wanted = normal;
      } else if (STYLES.has(name)) {
        wanted = STYLES.get(name)!;
      } else if (PAUSES[name]) {
        say(PAUSES[name]!);
      } else if (canPerform && SOUNDS[name]) {
        say(SOUNDS[name]!);
      }
    }
    say(text.slice(from));
  };

  return {
    appendText: chunk => {
      if (dead) {
        return;
      }
      held += chunk;
      const tail = PARTIAL.exec(held);
      const cut = tail ? tail.index : held.length;
      feed(held.slice(0, cut));
      held = held.slice(cut);
    },
    finalize: () => {
      feed(held);
      held = '';
      return current.finalize();
    },
    cancel: async () => {
      dead = true;
      held = '';
      await Promise.all(all.map(h => h.cancel()));
    },
  };
};
