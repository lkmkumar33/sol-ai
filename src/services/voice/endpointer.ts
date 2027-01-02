import {
  ASR_MIN_SPEECH_MS,
  ASR_SAMPLE_RATE,
  ASR_SEGMENT_LEAD_IN_MS,
  ASR_VAD_RMS_FLOOR,
} from '../asr/constants';
import {int16PcmToFloat32} from '../asr/energyVad';

import {vtrace} from '../../utils/voiceTrace';

import {
  VOICE_ENDPOINT_HANG_MS,
  VOICE_MAX_UTTERANCE_MS,
  VOICE_MODEL_START,
  VOICE_MODEL_SUSTAIN,
  VOICE_PAUSED_MS,
  VOICE_SILENCE_RMS,
  VOICE_SUSTAIN_RATIO,
} from './constants';

const BYTES_PER_MS = (ASR_SAMPLE_RATE * 2) / 1000;

const isVoiced = (chunk: Uint8Array, floor: number): boolean => {
  const samples = int16PcmToFloat32(chunk);
  if (samples.length === 0) {
    return false;
  }
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSquares += samples[i]! * samples[i]!;
  }
  return Math.sqrt(sumSquares / samples.length) >= floor;
};

/**
 * Finds the end of one spoken utterance in a live 16-bit PCM stream: a
 * pause of `VOICE_ENDPOINT_HANG_MS` after at least `ASR_MIN_SPEECH_MS` of
 * voiced audio, or `ASR_MAX_SEGMENT_MS` of audio. Silence before speech is
 * trimmed to a short lead-in; voiced blips too short to be speech are
 * dropped once the silence after them reaches the hang.
 */
export class Endpointer {
  private chunks: Uint8Array[] = [];
  private bytes = 0;
  private voicedBytes = 0;
  private silentBytes = 0;
  private soundBytes = 0;
  /** Silence that ends the utterance (ms). */
  hangMs: number = VOICE_ENDPOINT_HANG_MS;

  /** Speech was heard and the speaker has gone quiet, but not for long. */
  get isPaused(): boolean {
    return (
      this.voicedBytes > 0 && this.silentBytes >= VOICE_PAUSED_MS * BYTES_PER_MS
    );
  }

  /** A copy of the audio so far; the buffer is left as it is. */
  peek(): Uint8Array {
    const pcm = new Uint8Array(this.bytes);
    let offset = 0;
    for (const chunk of this.chunks) {
      pcm.set(chunk, offset);
      offset += chunk.length;
    }
    return pcm;
  }

  /** Bytes buffered so far. */
  get length(): number {
    return this.bytes;
  }

  /** Where the last sound that wasn't silence ends, in bytes. */
  get soundEnd(): number {
    return this.soundBytes;
  }

  get voicedLength(): number {
    return this.voicedBytes;
  }

  /** Puts an earlier part of the same sentence back in front. */
  prepend(pcm: Uint8Array, voicedBytes: number): void {
    this.chunks.unshift(pcm);
    this.bytes += pcm.length;
    this.voicedBytes += voicedBytes;
    this.soundBytes = this.soundBytes
      ? this.soundBytes + pcm.length
      : pcm.length;
  }

  /** True once enough voiced audio was heard to count as speech. */
  get hasSpeech(): boolean {
    return this.voicedBytes >= ASR_MIN_SPEECH_MS * BYTES_PER_MS;
  }

  get voicedMs(): number {
    return Math.round(this.voicedBytes / BYTES_PER_MS);
  }

  /**
   * `speech` is the speech model's latest probability, when there is one. It
   * can only turn a loud chunk down, never count a quiet one.
   */
  push(chunk: Uint8Array, speech?: number): 'none' | 'endpoint' {
    this.chunks.push(chunk);
    this.bytes += chunk.length;
    // A short dip inside a word doesn't end the easier "still talking" level.
    const inSpeech =
      this.voicedBytes > 0 && this.silentBytes < VOICE_PAUSED_MS * BYTES_PER_MS;
    if (isVoiced(chunk, VOICE_SILENCE_RMS)) {
      this.soundBytes = this.bytes;
    }
    const floor = ASR_VAD_RMS_FLOOR * (inSpeech ? VOICE_SUSTAIN_RATIO : 1);
    const needed = inSpeech ? VOICE_MODEL_SUSTAIN : VOICE_MODEL_START;
    if (isVoiced(chunk, floor) && (speech === undefined || speech >= needed)) {
      if (this.voicedBytes === 0) {
        vtrace('vad.start');
      }
      this.voicedBytes += chunk.length;
      this.silentBytes = 0;
    } else {
      this.silentBytes += chunk.length;
    }

    if (this.voicedBytes === 0) {
      this.trimLeadIn();
      return 'none';
    }
    const paused = this.silentBytes >= this.hangMs * BYTES_PER_MS;
    if (paused && !this.hasSpeech) {
      vtrace('vad.drop', {voicedMs: this.voicedMs});
      this.voicedBytes = 0;
      this.trimLeadIn();
      return 'none';
    }
    if (paused || this.bytes >= VOICE_MAX_UTTERANCE_MS * BYTES_PER_MS) {
      vtrace('vad.end', {
        by: paused ? 'pause' : 'max',
        ms: Math.round(this.bytes / BYTES_PER_MS),
      });
      return 'endpoint';
    }
    return 'none';
  }

  /** A manual endpoint: true when there is speech to transcribe. */
  tap(): boolean {
    return this.hasSpeech;
  }

  /** The buffered utterance; the endpointer starts over. */
  take(): Uint8Array {
    const pcm = this.peek();
    this.reset();
    return pcm;
  }

  reset(): void {
    this.chunks = [];
    this.bytes = 0;
    this.voicedBytes = 0;
    this.silentBytes = 0;
    this.soundBytes = 0;
  }

  private trimLeadIn(): void {
    const keep = ASR_SEGMENT_LEAD_IN_MS * BYTES_PER_MS;
    while (
      this.chunks.length > 1 &&
      this.bytes - this.chunks[0]!.length >= keep
    ) {
      const dropped = this.chunks.shift()!.length;
      this.bytes -= dropped;
      this.soundBytes = Math.max(0, this.soundBytes - dropped);
    }
  }
}
