import {nextMicLevel} from '../micLevel';

const pcm = (amplitude: number) => {
  const samples = new Int16Array(160).fill(Math.round(amplitude * 32767));
  return new Uint8Array(samples.buffer);
};

describe('nextMicLevel', () => {
  it('stays dark in silence', () => {
    expect(nextMicLevel(0, pcm(0))).toBe(0);
  });

  it('rises with a louder voice and tops out at 1', () => {
    expect(nextMicLevel(0, pcm(0.04))).toBeGreaterThan(0);
    expect(nextMicLevel(0, pcm(0.08))).toBeGreaterThan(
      nextMicLevel(0, pcm(0.04)),
    );
    expect(nextMicLevel(0, pcm(0.9))).toBe(1);
  });

  it('fades to dark after the voice stops', () => {
    let level = nextMicLevel(0, pcm(0.5));
    for (let i = 0; i < 30; i++) {
      level = nextMicLevel(level, pcm(0));
    }
    expect(level).toBe(0);
  });

  it('stays lit through the short gap between words', () => {
    let level = nextMicLevel(0, pcm(0.08));
    for (let i = 0; i < 6; i++) {
      level = nextMicLevel(level, pcm(0));
    }
    expect(level).toBeGreaterThan(0);
  });
});
