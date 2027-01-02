import {Platform} from 'react-native';

import * as RNFS from '@dr.pogodin/react-native-fs';

import {int16PcmToFloat32} from '../asr/energyVad';

/**
 * Speech detection with the Silero VAD v5 model (MIT, see
 * LICENSE-SILERO-VAD.txt). Loudness can't tell a voice from a fan, typing or
 * music; the model can.
 */
export const SILERO_ASSET = 'silero_vad.onnx';

/** Samples the model reads at 16 kHz, after the tail of the window before. */
const WINDOW = 512;
const CONTEXT = 64;
const STATE_SIZE = 2 * 128;

/** One model run: speech probability and the state for the next window. */
export type RunWindow = (
  input: Float32Array,
  state: Float32Array,
) => Promise<{speech: number; state: Float32Array}>;

export class SileroVad {
  /** How likely the latest audio is speech, 0 to 1; undefined until known. */
  probability: number | undefined;
  private state: Float32Array = new Float32Array(STATE_SIZE);
  private context: Float32Array = new Float32Array(CONTEXT);
  private pending: Float32Array = new Float32Array(0);
  private queue: Promise<void> = Promise.resolve();
  private generation = 0;
  private broken = false;

  constructor(private readonly run: RunWindow) {}

  /** Scores one 16-bit PCM chunk, in order; resolves when it is done. */
  push(chunk: Uint8Array): Promise<void> {
    const generation = this.generation;
    const frame = int16PcmToFloat32(chunk);
    this.queue = this.queue.then(() => this.score(frame, generation));
    return this.queue;
  }

  /** A new stream: forget the audio and scores of the last one. */
  reset(): void {
    this.generation++;
    this.probability = undefined;
    this.state = new Float32Array(STATE_SIZE);
    this.context = new Float32Array(CONTEXT);
    this.pending = new Float32Array(0);
  }

  private async score(frame: Float32Array, generation: number): Promise<void> {
    if (generation !== this.generation || this.broken) {
      return;
    }
    const samples = new Float32Array(this.pending.length + frame.length);
    samples.set(this.pending);
    samples.set(frame, this.pending.length);
    let at = 0;
    let most: number | undefined;
    try {
      for (; at + WINDOW <= samples.length; at += WINDOW) {
        const input = new Float32Array(CONTEXT + WINDOW);
        input.set(this.context);
        input.set(samples.subarray(at, at + WINDOW), CONTEXT);
        const result = await this.run(input, this.state);
        if (generation !== this.generation) {
          return;
        }
        this.state = result.state;
        this.context = input.slice(WINDOW);
        most = Math.max(most ?? 0, result.speech);
      }
    } catch (err) {
      // Voice mode carries on with the loudness check alone.
      console.warn('[voiceMode] speech model failed:', err);
      this.broken = true;
      this.probability = undefined;
      return;
    }
    this.pending = samples.slice(at);
    if (most !== undefined) {
      this.probability = most;
    }
  }
}

let loading: Promise<RunWindow | null> | null = null;

async function loadRunWindow(): Promise<RunWindow | null> {
  const {InferenceSession, Tensor} = require('onnxruntime-react-native');
  const path = `${RNFS.DocumentDirectoryPath}/${SILERO_ASSET}`;
  await RNFS.copyFileAssets(SILERO_ASSET, path);
  const session = await InferenceSession.create(path);
  const sampleRate = new Tensor(
    'int64',
    BigInt64Array.from([BigInt(16000)]),
    [],
  );
  return async (input, state) => {
    const output = await session.run({
      input: new Tensor('float32', input, [1, input.length]),
      state: new Tensor('float32', state, [2, 1, 128]),
      sr: sampleRate,
    });
    return {
      speech: output.output.data[0] as number,
      state: Float32Array.from(output.stateN.data as Float32Array),
    };
  };
}

/** The detector, or null where the model can't be used (iOS has no copy). */
export async function loadSileroVad(): Promise<SileroVad | null> {
  if (Platform.OS !== 'android') {
    return null;
  }
  loading ??= loadRunWindow().catch(err => {
    console.warn('[voiceMode] speech model unavailable:', err);
    loading = null;
    return null;
  });
  const run = await loading;
  return run ? new SileroVad(run) : null;
}
