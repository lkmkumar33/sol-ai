import type {Tier} from '../deviceRules/types';
import type {EngineId} from '../tts/types';

/**
 * A local model's voice reply holds its first speech chunk until the reply
 * settles or this long after the stream opens (ms). Synthesis next to a
 * decoding model roughly doubles time to first audio.
 */
export const VOICE_FIRST_CHUNK_HOLD_MS = 1500;

/**
 * Engines whose voice reply starts at the first clause; every other engine
 * starts at the first sentence.
 */
export const VOICE_CLAUSE_FIRST_CHUNK_ENGINES: ReadonlySet<EngineId> = new Set([
  'kokoro',
  'supertonic',
]);

/**
 * Word cap on a clause first chunk, by device tier. An unresolved tier keeps
 * the speech library's default of 12.
 */
export const VOICE_FIRST_CHUNK_MAX_WORDS: Readonly<Record<Tier, number>> = {
  flagship: 24,
  high: 20,
  mid: 16,
  low: 12,
};

/** Silence after speech that ends an utterance (ms). */
export const VOICE_ENDPOINT_HANG_MS = 600;

/** How long a silence must last before Sol answers (ms), by user choice. */
export const VOICE_PAUSE_MS = {
  fast: VOICE_ENDPOINT_HANG_MS,
  normal: 900,
  patient: 2500,
  long: 5000,
} as const;

/** Extra wait when the words so far end on a joining word (ms). */
export const VOICE_UNFINISHED_EXTRA_MS = 1500;

/** Words that show a sentence isn't over yet. */
export const VOICE_JOINING_WORDS: ReadonlySet<string> = new Set(
  'and but or because so then aur lekin magar kyunki ki toh phir matlab और लेकिन मगर क्योंकि कि तो फिर'.split(
    ' ',
  ),
);

/** Longest voice turn; Whisper decodes long audio in windows (ms). */
export const VOICE_MAX_UTTERANCE_MS = 90_000;

/** Live captions stop re-decoding past this much audio (ms). */
export const VOICE_DRAFT_MAX_MS = 30_000;

/** A chunk quieter than this is silence; anything louder may hold words. */
export const VOICE_SILENCE_RMS = 0.003;

export type VoicePauseMode = keyof typeof VOICE_PAUSE_MS;

/** Silence inside an utterance that counts as "paused", not finished (ms). */
export const VOICE_PAUSED_MS = 300;

/** Once speaking, a quieter chunk still counts as speech (hysteresis). */
export const VOICE_SUSTAIN_RATIO = 0.6;

/** Speech probability that starts speech, and the lower one that keeps it. */
export const VOICE_MODEL_START = 0.5;
export const VOICE_MODEL_SUSTAIN = 0.35;

/** Shortest gap between two live-caption decodes (ms). */
export const VOICE_DRAFT_INTERVAL_MS = 700;

/**
 * Wait after stopping the mic before starting it again (ms): three 50 ms
 * chunks. On Android the recorder's read thread releases the shared
 * recorder when it ends, so a restart sooner can lose the new recorder.
 */
export const VOICE_CAPTURE_SETTLE_MS = 150;

/**
 * A started mic that delivers no audio within this long (ms) is restarted
 * once, then voice mode ends. iOS reports a failed recorder start only in
 * its log. Bringing up a Bluetooth headset's mic route takes 1–3 s.
 */
export const VOICE_MIC_WATCHDOG_MS = 3000;

/**
 * Loading Whisper and the voice longer than this (ms) ends the start with a
 * warning. A first load on a mid-range phone took about 21 s.
 */
export const VOICE_START_TIMEOUT_MS = 45_000;
