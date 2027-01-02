import {Endpointer} from '../endpointer';
import {SileroVad} from '../sileroVad';

const loud = (bytes = 1600) => {
  const chunk = new Uint8Array(bytes);
  const view = new DataView(chunk.buffer);
  for (let i = 0; i < bytes / 2; i++) {
    view.setInt16(i * 2, i % 2 ? 3000 : -3000, true);
  }
  return chunk;
};

const scoring = (speech: number) =>
  jest.fn(async (_input: Float32Array, state: Float32Array) => ({
    speech,
    state,
  }));

describe('SileroVad', () => {
  it('feeds the model whole windows and keeps the remainder', async () => {
    const run = scoring(0.9);
    const vad = new SileroVad(run);
    await vad.push(loud()); // 800 samples: one window, 288 left over
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]![0]).toHaveLength(576);
    await vad.push(loud()); // 1088 samples: two more
    expect(run).toHaveBeenCalledTimes(3);
    expect(vad.probability).toBe(0.9);
    vad.reset();
    expect(vad.probability).toBeUndefined();
  });

  it('gives up quietly when the model fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const run = jest.fn().mockRejectedValue(new Error('bad model'));
    const vad = new SileroVad(run);
    await vad.push(loud());
    await vad.push(loud());
    expect(vad.probability).toBeUndefined();
    expect(run).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('turns down loud noise but never counts silence', () => {
    const noise = new Endpointer();
    const silence = new Endpointer();
    for (let i = 0; i < 20; i++) {
      noise.push(loud(), 0.05);
      silence.push(new Uint8Array(1600), 0.99);
    }
    expect(noise.hasSpeech).toBe(false);
    expect(silence.hasSpeech).toBe(false);
  });
});
