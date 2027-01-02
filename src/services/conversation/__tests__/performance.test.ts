import {performingStream, Delivery} from '../performance';

const run = (chunks: string[], canPerform = true) => {
  const spoken: [Delivery, string][] = [];
  const handle = performingStream(delivery => {
    const part: [Delivery, string] = [delivery, ''];
    spoken.push(part);
    return {
      appendText: t => {
        part[1] += t;
      },
      finalize: async () => {},
      cancel: async () => {},
    };
  }, canPerform);
  chunks.forEach(c => handle.appendText(c));
  handle.finalize();
  return spoken.filter(p => p[1].trim());
};

describe('performingStream', () => {
  it('changes the voice for the tagged sentence only', () => {
    const parts = run(['Hi. [exc', 'ited] You won! Now rest.']);
    expect(parts.map(p => p[0].pitch)).toEqual([undefined, 1.15, undefined]);
    expect(parts.map(p => p[1]).join('')).toBe('Hi.  You won! Now rest.');
  });
  it('makes sounds, or stays quiet when the voice cannot', () => {
    expect(run(['[chuckle] ok'])[0]![1]).toBe('<laugh> ok');
    expect(run(['[chuckle] [singing] ok'], false)[0]![1].trim()).toBe('ok');
  });
});
