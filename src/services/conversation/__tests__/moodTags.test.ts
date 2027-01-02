import {expressiveStream, toExpressive} from '../expression';

const stream = (chunks: string[], canPerform: boolean) => {
  let out = '';
  const handle = expressiveStream(
    {
      appendText: t => {
        out += t;
      },
      finalize: async () => {},
      cancel: async () => {},
    },
    canPerform,
  );
  chunks.forEach(c => handle.appendText(c));
  handle.finalize();
  return out;
};

describe('mood tags', () => {
  it('performs laughs and sighs', () => {
    expect(toExpressive('[chuckle] Nice. `[sad]` Sorry.', true)).toBe(
      '<laugh> Nice. <sigh> Sorry.',
    );
  });
  it('never reads tag words, even split across chunks', () => {
    const out = stream(
      ['`[exc', 'ited]` Great [whisper in ', 'small voice] news'],
      false,
    );
    expect(out).not.toMatch(/excited|whisper|voice|\[|`/);
    expect(out).toContain('news');
  });
  it('keeps other brackets', () => {
    expect(toExpressive('See [1] and [the docs](x)', false)).toContain('[1]');
  });
  it('reads none of the listed tags', () => {
    const tags =
      'pause|emphasis|laughing|inhale|chuckle|tsk|singing|excited|laughing tone|interrupting|chuckling|excited tone|volume up|echo|angry|low volume|sigh|low voice|whisper|screaming|shouting|loud|surprised|short pause|exhale|delight|panting|audience laughter|with strong accent|volume down|clearing throat|sad|moaning|shocked';
    for (const name of tags.split('|')) {
      expect(toExpressive(`[${name}] hi`, false).trim()).toBe('hi');
    }
  });
});
