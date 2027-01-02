import {parseWav, VoiceSampleError} from '../wav';

const wav = (seconds: number, channels = 1, value = 8000, rate = 16000) => {
  const frames = Math.round(seconds * rate);
  const bytes = new Uint8Array(44 + frames * channels * 2);
  const view = new DataView(bytes.buffer);
  const tag = (at: number, text: string) =>
    [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, frames * channels * 2, true);
  for (let i = 0; i < frames * channels; i++) {
    view.setInt16(44 + i * 2, value, true);
  }
  return bytes;
};

const problemOf = (bytes: Uint8Array) => {
  try {
    parseWav(bytes);
  } catch (err) {
    return (err as VoiceSampleError).problem;
  }
  return null;
};

describe('voice sample reader', () => {
  it('reads 16-bit stereo as mono', () => {
    const sample = parseWav(wav(6, 2));
    expect(sample.sampleRate).toBe(16000);
    expect(sample.samples).toHaveLength(6 * 16000);
    expect(sample.samples[0]).toBeCloseTo(8000 / 32768);
  });

  it('rejects samples it cannot use', () => {
    expect(problemOf(wav(2))).toBe('length');
    expect(problemOf(wav(31))).toBe('length');
    expect(problemOf(wav(6, 1, 0))).toBe('silent');
    expect(problemOf(new Uint8Array(100))).toBe('format');
  });
});
