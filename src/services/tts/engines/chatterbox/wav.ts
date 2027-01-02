/** Reads a WAV voice sample into mono samples. */

export const MIN_SAMPLE_SECONDS = 5;
export const MAX_SAMPLE_SECONDS = 30;
export const MAX_SAMPLE_FILE_BYTES = 12 * 1024 * 1024;

export type SampleProblem = 'format' | 'length' | 'silent';

export class VoiceSampleError extends Error {
  constructor(readonly problem: SampleProblem) {
    super(`Unusable voice sample: ${problem}`);
  }
}

export interface VoiceSample {
  samples: Float32Array;
  sampleRate: number;
}

export const parseWav = (bytes: Uint8Array): VoiceSample => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) =>
    String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') {
    throw new VoiceSampleError('format');
  }

  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let bits = 0;
  let data: {start: number; length: number} | null = null;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (tag(at) === 'fmt ' && body + 16 <= bytes.length) {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
      // WAVE_FORMAT_EXTENSIBLE keeps the real format in its sub-format field.
      if (format === 0xfffe && size >= 26) {
        format = view.getUint16(body + 24, true);
      }
    } else if (tag(at) === 'data') {
      data = {start: body, length: Math.min(size, bytes.length - body)};
    }
    at = body + size + (size % 2);
  }

  const pcm = format === 1 && (bits === 16 || bits === 24 || bits === 32);
  const float = format === 3 && bits === 32;
  if (!data || !channels || !sampleRate || (!pcm && !float)) {
    throw new VoiceSampleError('format');
  }

  const width = bits / 8;
  const frames = Math.floor(data.length / (width * channels));
  const seconds = frames / sampleRate;
  if (seconds < MIN_SAMPLE_SECONDS || seconds > MAX_SAMPLE_SECONDS) {
    throw new VoiceSampleError('length');
  }

  const read = (at: number): number => {
    if (float) {
      return view.getFloat32(at, true);
    }
    if (bits === 16) {
      return view.getInt16(at, true) / 0x8000;
    }
    if (bits === 32) {
      return view.getInt32(at, true) / 0x80000000;
    }
    const high = view.getInt8(at + 2);
    return (high * 0x10000 + view.getUint16(at, true)) / 0x800000;
  };

  const samples = new Float32Array(frames);
  let peak = 0;
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      sum += read(data.start + (i * channels + c) * width);
    }
    samples[i] = sum / channels;
    peak = Math.max(peak, Math.abs(samples[i]!));
  }
  if (!(peak > 0.01)) {
    throw new VoiceSampleError('silent');
  }
  return {samples, sampleRate};
};
