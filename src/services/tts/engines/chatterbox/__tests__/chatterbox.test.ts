import * as RNFS from '@dr.pogodin/react-native-fs';
import {neuralAudioPlayer} from '@pocketpalai/react-native-speech/engine-sdk';
import {initLlama} from 'llama.rn';

import {ttsRuntime} from '../../../runtime';
import {ChatterboxEngine, VoiceCopyUnsupportedError} from '..';
import {detectLanguage, takeSentences, toPrompt} from '../text';
import {CHATTERBOX_MY_VOICE, CHATTERBOX_VOICES} from '../voices';
import * as wav from '../wav';

const voice = CHATTERBOX_VOICES[0]!;
const RATE = 24000;

const makeContext = (seconds: number[] = []) => {
  let call = 0;
  return {
    initVocoder: jest.fn().mockResolvedValue(true),
    releaseVocoder: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
    stopCompletion: jest.fn().mockResolvedValue(undefined),
    clearCache: jest.fn().mockResolvedValue(undefined),
    getFormattedAudioCompletion: jest.fn(async ({prompt}) => ({
      completionParams: {prompt},
    })),
    completion: jest.fn().mockResolvedValue({audio_tokens: [1, 2, 3]}),
    decodeAudioTokens: jest.fn(async () =>
      new Array(Math.round((seconds[call++] ?? 5) * RATE)).fill(0),
    ),
    getAudioSampleRate: jest.fn().mockResolvedValue(RATE),
  };
};

describe('chatterbox text', () => {
  it('picks Hindi only for mostly Devanagari sentences', () => {
    expect(detectLanguage('How are you?')).toBe('en');
    expect(detectLanguage('आप कैसे हैं?')).toBe('hi');
    expect(detectLanguage('The word for water is पानी here.')).toBe('en');
    expect(toPrompt('Hello There')).toBe('[en]hello there');
  });

  it('splits finished sentences and keeps the tail', () => {
    expect(takeSentences('One. Two is 3.5 metres। Thr')).toEqual({
      sentences: ['One.', 'Two is 3.5 metres।'],
      rest: ' Thr',
    });
    expect(takeSentences('Thr', true).sentences).toEqual(['Thr']);
    expect(takeSentences('... \n', true).sentences).toEqual([]);
  });

  it('cuts very long sentences without losing words', () => {
    const long = 'word '.repeat(120).trim();
    const {sentences} = takeSentences(long, true);
    expect(sentences.every(s => s.length <= 200)).toBe(true);
    expect(sentences.join(' ')).toBe(long);
  });
});

describe('ChatterboxEngine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ttsRuntime._resetForTests();
  });

  it('speaks each sentence in order with its language', async () => {
    const context = makeContext();
    (initLlama as jest.Mock).mockResolvedValue(context);
    const onProgress = jest.fn();
    const handle = new ChatterboxEngine().playStreaming(voice, undefined, {
      onProgress,
    });
    handle.appendText('Good morning. आप कैसे ');
    handle.appendText('हैं?');
    await handle.finalize();

    expect(
      context.getFormattedAudioCompletion.mock.calls.map(c => c[0].prompt),
    ).toEqual(['[en]good morning.', toPrompt('आप कैसे हैं?')]);
    expect(neuralAudioPlayer.play).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(initLlama).toHaveBeenCalledTimes(1);
  });

  it('retries a cut-off take and plays the longer one', async () => {
    const context = makeContext([0.1, 3]);
    (initLlama as jest.Mock).mockResolvedValue(context);
    const handle = new ChatterboxEngine().playStreaming(voice);
    handle.appendText('This sentence is long enough to need real audio.');
    await handle.finalize();

    expect(context.completion).toHaveBeenCalledTimes(2);
    const [audio] = (neuralAudioPlayer.play as jest.Mock).mock.calls[0];
    expect(audio.duration).toBe(3);
  });

  it('reports a failure when the model gives no audio', async () => {
    const context = makeContext();
    context.completion.mockResolvedValue({audio_tokens: []});
    (initLlama as jest.Mock).mockResolvedValue(context);
    const handle = new ChatterboxEngine().playStreaming(voice);
    handle.appendText('Hello.');
    await expect(handle.finalize()).rejects.toThrow('no audio');
  });

  it('plays nothing after cancel', async () => {
    (initLlama as jest.Mock).mockResolvedValue(makeContext());
    const handle = new ChatterboxEngine().playStreaming(voice);
    handle.appendText('Hello. ');
    await handle.cancel();
    await handle.finalize();
    await ttsRuntime.release();
    expect(neuralAudioPlayer.play).not.toHaveBeenCalled();
  });

  it('frees the model when the runtime releases it', async () => {
    const context = makeContext();
    (initLlama as jest.Mock).mockResolvedValue(context);
    await ttsRuntime.acquire(new ChatterboxEngine(), async () => {});
    await ttsRuntime.release();
    expect(context.releaseVocoder).toHaveBeenCalled();
    expect(context.release).toHaveBeenCalled();
  });
});

describe('ChatterboxEngine my voice', () => {
  const speaker = {release: jest.fn().mockResolvedValue(undefined)};
  const cloningContext = (canCopy: boolean) => ({
    ...makeContext(),
    getTTSCapabilities: jest
      .fn()
      .mockResolvedValue({canSpeakerFromAudio: canCopy}),
    createSpeaker: jest.fn().mockResolvedValue(speaker),
    saveSpeaker: jest.fn().mockResolvedValue(undefined),
    loadSpeaker: jest.fn().mockResolvedValue(speaker),
  });

  beforeEach(() => {
    jest.clearAllMocks();
    ttsRuntime._resetForTests();
    (RNFS.stat as jest.Mock).mockResolvedValue({size: 1000});
    (RNFS.readFile as jest.Mock).mockResolvedValue('AAAA');
    (RNFS.unlink as jest.Mock).mockResolvedValue(undefined);
    (RNFS.moveFile as jest.Mock).mockResolvedValue(undefined);
    jest
      .spyOn(wav, 'parseWav')
      .mockReturnValue({samples: new Float32Array(10), sampleRate: 16000});
  });

  it('copies the sample and saves it', async () => {
    const context = cloningContext(true);
    (initLlama as jest.Mock).mockResolvedValue(context);

    await new ChatterboxEngine().importVoice('file:///cache/voice.wav');

    expect(context.createSpeaker).toHaveBeenCalledWith(
      expect.objectContaining({refAudioSampleRate: 16000}),
    );
    expect(context.saveSpeaker).toHaveBeenCalledTimes(1);
    expect(RNFS.moveFile).toHaveBeenCalledTimes(1);
  });

  it('says so when the model cannot copy voices', async () => {
    const context = cloningContext(false);
    (initLlama as jest.Mock).mockResolvedValue(context);

    await expect(
      new ChatterboxEngine().importVoice('/cache/voice.wav'),
    ).rejects.toBeInstanceOf(VoiceCopyUnsupportedError);
    expect(context.createSpeaker).not.toHaveBeenCalled();
  });

  it('speaks with the saved voice when it is selected', async () => {
    const context = cloningContext(true);
    (initLlama as jest.Mock).mockResolvedValue(context);
    const handle = new ChatterboxEngine().playStreaming(CHATTERBOX_MY_VOICE);
    handle.appendText('Hello.');
    await handle.finalize();

    expect(context.getFormattedAudioCompletion).toHaveBeenCalledWith(
      expect.objectContaining({speaker}),
    );
    expect(context.completion).toHaveBeenCalledWith(
      expect.objectContaining({speaker}),
    );
  });
});
