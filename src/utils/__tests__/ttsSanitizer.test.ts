import {
  playSoundEffect,
  prepareTextForSpeech,
  registerSoundEffectPlayer,
  toneFor,
} from '../ttsSanitizer';
import {expressiveStream} from '../../services/conversation/expression';

describe('prepareTextForSpeech', () => {
  it.each([
    '*giggles* Sure thing.',
    '*laughs softly* Sure thing.',
    '[chuckles] Sure thing.',
    '(laughs) Sure thing.',
  ])('does not speak the cue in "%s"', raw => {
    expect(prepareTextForSpeech(raw)).toEqual({
      text: 'Sure thing.',
      emotion: 'happy',
      soundEffect: 'laugh',
    });
  });

  it('reads sighs and sad openings', () => {
    expect(prepareTextForSpeech('(sighs) I see.').soundEffect).toBe('sigh');
    expect(prepareTextForSpeech('Oh no, what happened?').emotion).toBe('sad');
  });

  it('keeps ordinary brackets and removes stray markdown', () => {
    expect(prepareTextForSpeech('## Use **DNS** (name lookup) ~').text).toBe(
      'Use DNS (name lookup)',
    );
    expect(prepareTextForSpeech('Open settings.')).toEqual({
      text: 'Open settings.',
      emotion: 'neutral',
    });
  });

  it('keeps sound tags only for voices that perform them', () => {
    expect(prepareTextForSpeech('(laughs) ok', {performTags: true}).text).toBe(
      '<laugh> ok',
    );
  });

  it('does not leak a cue split across streamed pieces', async () => {
    const out: string[] = [];
    const stream = expressiveStream(
      {
        appendText: t => out.push(t),
        finalize: async () => {},
        cancel: async () => {},
      },
      false,
    );
    ['Hi (lau', 'ghs) there *gig', 'gles* friend (sig'].forEach(t =>
      stream.appendText(t),
    );
    await stream.finalize();
    expect(out.join('')).not.toMatch(/laugh|giggl|sig/);
  });

  it('keeps tone within a narrow range', () => {
    for (const emotion of ['happy', 'sad'] as const) {
      const {rate, pitch} = toneFor(emotion);
      expect(rate).toBeGreaterThanOrEqual(0.9);
      expect(pitch).toBeLessThanOrEqual(1.1);
    }
    expect(toneFor('neutral')).toEqual({});
  });

  it('is safe with no sound player or a failing one', async () => {
    await expect(playSoundEffect('laugh')).resolves.toBeUndefined();
    registerSoundEffectPlayer(() => {
      throw new Error('missing file');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(playSoundEffect('laugh')).resolves.toBeUndefined();
    warn.mockRestore();
    registerSoundEffectPlayer(null);
  });
});
