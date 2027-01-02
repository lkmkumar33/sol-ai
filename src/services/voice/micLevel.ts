import {ASR_VAD_RMS_FLOOR} from '../asr/constants';
import {int16PcmToFloat32} from '../asr/energyVad';

/** Loudness (RMS) at which the orb is fully lit: a clear voice at arm's length. */
const FULL_RMS = 0.12;
/** How much of the last level is kept, so the glow fades and doesn't flicker. */
const DECAY = 0.85;
const OFF_BELOW = 0.05;

/**
 * The orb's level, 0 to 1, after one chunk of 16-bit PCM. Sound below the
 * speech floor counts as silence.
 */
export const nextMicLevel = (previous: number, chunk: Uint8Array): number => {
  const samples = int16PcmToFloat32(chunk);
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSquares += samples[i]! * samples[i]!;
  }
  const rms = samples.length ? Math.sqrt(sumSquares / samples.length) : 0;
  const heard =
    rms >= ASR_VAD_RMS_FLOOR ? Math.min(1, 0.3 + (0.7 * rms) / FULL_RMS) : 0;
  const level = Math.max(heard, previous * DECAY);
  return level < OFF_BELOW ? 0 : Math.round(level * 100) / 100;
};
