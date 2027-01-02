import * as RNFS from '@dr.pogodin/react-native-fs';
import {neuralAudioPlayer} from '@pocketpalai/react-native-speech/engine-sdk';
import {initLlama, type LlamaContext, type LlamaSpeaker} from 'llama.rn';

import {
  CHATTERBOX_FILES,
  CHATTERBOX_MODEL_BASE_URL,
  CHATTERBOX_MODEL_SUBDIR,
  TTS_PARENT_SUBDIR,
} from '../../constants';
import {ttsRuntime} from '../../runtime';
import type {
  NeuralEngine,
  StreamOptions,
  StreamingHandle,
  Voice,
} from '../../types';
import {takeSentences, toPrompt} from './text';
import {CHATTERBOX_MY_VOICE, CHATTERBOX_VOICES} from './voices';
import {MAX_SAMPLE_FILE_BYTES, parseWav, VoiceSampleError} from './wav';

/** Audio shorter than this per character means the model stopped early. */
const MIN_SECONDS_PER_CHARACTER = 0.03;
const MAX_SPEECH_TOKENS = 800;
const MY_VOICE_FILE = 'my-voice.gguf';

/** The downloaded model files cannot copy a voice. */
export class VoiceCopyUnsupportedError extends Error {}

const decodeBase64 = (text: string): Uint8Array =>
  Uint8Array.from(atob(text), char => char.charCodeAt(0));

interface Audio {
  samples: Float32Array;
  sampleRate: number;
}

/**
 * Chatterbox Multilingual (English and Hindi here), run on the CPU by
 * llama.rn's text-to-speech support: one llama context for the speech model
 * and a codec file that turns its tokens into audio. It does not use the
 * `Speech` library for synthesis, only its PCM player.
 *
 * Experimental: speed depends heavily on the phone.
 */
export class ChatterboxEngine implements NeuralEngine {
  readonly id = 'chatterbox' as const;

  private context: LlamaContext | null = null;
  private loading: Promise<LlamaContext> | null = null;
  /** One synthesis at a time: a llama context runs one completion. */
  private synthesis: Promise<unknown> = Promise.resolve();
  private mySpeaker: LlamaSpeaker | null = null;
  /** Bumped by stop(); work from an older generation is dropped. */
  private generation = 0;

  getModelPath(): string {
    return `${RNFS.DocumentDirectoryPath}/${CHATTERBOX_MODEL_SUBDIR}`;
  }

  private filePath(name: string): string {
    return `${this.getModelPath()}/${name}`;
  }

  async isInstalled(): Promise<boolean> {
    try {
      // A file gets its final name only after its download is verified.
      for (const file of Object.values(CHATTERBOX_FILES)) {
        if (!(await RNFS.exists(this.filePath(file)))) {
          return false;
        }
      }
      return true;
    } catch (err) {
      console.warn('[ChatterboxEngine] isInstalled check failed:', err);
      return false;
    }
  }

  async getVoices(): Promise<Voice[]> {
    return (await this.hasMyVoice())
      ? [...CHATTERBOX_VOICES, CHATTERBOX_MY_VOICE]
      : CHATTERBOX_VOICES;
  }

  async hasMyVoice(): Promise<boolean> {
    try {
      return await RNFS.exists(this.filePath(MY_VOICE_FILE));
    } catch {
      return false;
    }
  }

  /**
   * Copies the voice in a WAV file and stores it on the phone. A failed import
   * leaves the previously saved voice in place.
   */
  async importVoice(path: string): Promise<void> {
    const file = path.startsWith('file://')
      ? decodeURIComponent(path.slice(7))
      : path;
    if (Number((await RNFS.stat(file)).size) > MAX_SAMPLE_FILE_BYTES) {
      throw new VoiceSampleError('length');
    }
    const sample = parseWav(decodeBase64(await RNFS.readFile(file, 'base64')));

    await ttsRuntime.acquire(this, async () => {});
    const run = async () => {
      const context = await this.getContext();
      if (!(await context.getTTSCapabilities()).canSpeakerFromAudio) {
        throw new VoiceCopyUnsupportedError();
      }
      const speaker = await context.createSpeaker({
        refAudio: sample.samples,
        refAudioSampleRate: sample.sampleRate,
      });
      const dest = this.filePath(MY_VOICE_FILE);
      const part = `${dest}.part`;
      try {
        await context.saveSpeaker(speaker, part);
        await RNFS.unlink(dest).catch(() => {});
        await RNFS.moveFile(part, dest);
      } finally {
        await speaker.release().catch(() => {});
        await RNFS.unlink(part).catch(() => {});
      }
      await this.mySpeaker?.release().catch(() => {});
      this.mySpeaker = null;
    };
    const result = this.synthesis.then(run, run);
    this.synthesis = result.catch(() => {});
    await result;
  }

  private async speakerFor(
    context: LlamaContext,
    voiceId: string,
  ): Promise<LlamaSpeaker | undefined> {
    if (voiceId !== CHATTERBOX_MY_VOICE.id) {
      return undefined;
    }
    this.mySpeaker =
      this.mySpeaker ??
      (await context.loadSpeaker(this.filePath(MY_VOICE_FILE)));
    return this.mySpeaker;
  }

  async downloadModel(onProgress?: (progress: number) => void): Promise<void> {
    await RNFS.mkdir(`${RNFS.DocumentDirectoryPath}/${TTS_PARENT_SUBDIR}`, {
      NSURLIsExcludedFromBackupKey: true,
    });
    await RNFS.mkdir(this.getModelPath(), {
      NSURLIsExcludedFromBackupKey: true,
    });
    const files = Object.values(CHATTERBOX_FILES);
    for (const [index, name] of files.entries()) {
      await this.downloadFile(name, fraction =>
        onProgress?.((index + fraction) / files.length),
      );
    }
    onProgress?.(1);
  }

  /** A finished file is kept, so a retry only fetches what is missing. */
  private async downloadFile(
    name: string,
    onFraction: (fraction: number) => void,
  ): Promise<void> {
    const dest = this.filePath(name);
    if (await RNFS.exists(dest)) {
      return;
    }
    const part = `${dest}.part`;
    try {
      let expected = 0;
      const result = await RNFS.downloadFile({
        fromUrl: `${CHATTERBOX_MODEL_BASE_URL}/${name}`,
        toFile: part,
        background: false,
        discretionary: false,
        cacheable: false,
        progressInterval: 500,
        begin: res => {
          expected = res.contentLength;
        },
        progress: res => {
          if (res.contentLength > 0) {
            onFraction(Math.min(1, res.bytesWritten / res.contentLength));
          }
        },
      }).promise;
      if (result.statusCode !== 200) {
        throw new Error(
          `Failed to download ${name}: HTTP ${result.statusCode}`,
        );
      }
      const size = Number((await RNFS.stat(part)).size);
      if (expected > 0 && size !== expected) {
        throw new Error(`${name}: expected ${expected} bytes, got ${size}`);
      }
      if ((await RNFS.read(part, 4, 0, 'ascii')) !== 'GGUF') {
        throw new Error(`${name} is not a model file`);
      }
      await RNFS.moveFile(part, dest);
    } catch (err) {
      await RNFS.unlink(part).catch(() => {});
      throw err;
    }
  }

  async deleteModel(): Promise<void> {
    try {
      await this.release();
      if (await RNFS.exists(this.getModelPath())) {
        await RNFS.unlink(this.getModelPath());
      }
    } catch (err) {
      console.warn('[ChatterboxEngine] deleteModel failed:', err);
    }
  }

  async loadInto(): Promise<void> {
    await this.getContext();
  }

  private getContext(): Promise<LlamaContext> {
    if (this.context) {
      return Promise.resolve(this.context);
    }
    if (!this.loading) {
      this.loading = this.createContext().finally(() => {
        this.loading = null;
      });
    }
    return this.loading;
  }

  private async createContext(): Promise<LlamaContext> {
    const context = await initLlama({
      model: this.filePath(CHATTERBOX_FILES.model),
      n_ctx: 2048,
      // The model decodes a guidance pair, so it needs two sequences.
      n_parallel: 2,
      n_gpu_layers: 0,
      use_mlock: false,
    });
    try {
      const attached = await context.initVocoder({
        path: this.filePath(CHATTERBOX_FILES.codec),
        use_gpu: false,
      });
      if (!attached) {
        throw new Error('Could not load the Chatterbox codec');
      }
    } catch (err) {
      await context.release().catch(() => {});
      throw err;
    }
    this.context = context;
    return context;
  }

  /** Frees the model's memory. Called by `ttsRuntime` on an engine swap. */
  async release(): Promise<void> {
    this.generation++;
    await this.context?.stopCompletion().catch(() => {});
    await this.synthesis.catch(() => {});
    await this.loading?.catch(() => {});
    const context = this.context;
    this.context = null;
    // Releasing the context frees its speakers.
    this.mySpeaker = null;
    if (context) {
      await context.releaseVocoder().catch(() => {});
      await context.release();
    }
  }

  private async generate(
    context: LlamaContext,
    sentence: string,
    speaker: LlamaSpeaker | undefined,
  ): Promise<Audio> {
    await context.clearCache(false);
    const {completionParams} = await context.getFormattedAudioCompletion({
      prompt: toPrompt(sentence),
      ...(speaker ? {speaker} : {}),
    });
    const result = await context.completion({
      ...completionParams,
      ...(speaker ? {speaker} : {}),
      n_predict: MAX_SPEECH_TOKENS,
      seed: Math.floor(Math.random() * 0x7fffffff),
    });
    const tokens = result.audio_tokens ?? [];
    const samples = tokens.length
      ? Float32Array.from(await context.decodeAudioTokens(tokens))
      : new Float32Array(0);
    return {samples, sampleRate: await context.getAudioSampleRate()};
  }

  /** `null` when stopped before the audio was ready. */
  private synthesize(
    sentence: string,
    generation: number,
    voiceId: string,
  ): Promise<Audio | null> {
    const run = async () => {
      if (generation !== this.generation) {
        return null;
      }
      const context = await this.getContext();
      const minimum = MIN_SECONDS_PER_CHARACTER * sentence.length;
      const speaker = await this.speakerFor(context, voiceId);
      let best = await this.generate(context, sentence, speaker);
      // Generation is random, so a cut-off take usually works on a second try.
      if (
        generation === this.generation &&
        best.samples.length < minimum * best.sampleRate
      ) {
        const second = await this.generate(context, sentence, speaker);
        if (second.samples.length > best.samples.length) {
          best = second;
        }
      }
      if (generation !== this.generation) {
        return null;
      }
      if (best.samples.length === 0) {
        throw new Error('Chatterbox produced no audio');
      }
      return best;
    };
    const result = this.synthesis.then(run, run);
    this.synthesis = result.catch(() => {});
    return result;
  }

  private playAudio({samples, sampleRate}: Audio): Promise<void> {
    return neuralAudioPlayer.play(
      {
        samples,
        sampleRate,
        channels: 1,
        duration: samples.length / sampleRate,
      },
      {ducking: true, silentMode: 'obey'},
    );
  }

  async play(text: string, voice: Voice): Promise<void> {
    if (!(await this.isInstalled())) {
      throw new Error('Chatterbox model is not installed');
    }
    const handle = this.playStreaming(voice);
    handle.appendText(text);
    await handle.finalize();
  }

  /**
   * Speaks sentence by sentence. The next sentence is synthesized while the
   * current one plays, to shorten the gaps.
   */
  playStreaming(
    voice: Voice,
    waitFor?: Promise<void>,
    streamOpts?: StreamOptions,
  ): StreamingHandle {
    let generation: number | null = null;
    let buffer = '';
    let spoken = 0;
    let index = 0;
    let dead = false;
    let failure: unknown = null;
    let playback: Promise<void> = Promise.resolve();
    const pending: string[] = [];

    const enqueue = (sentence: string) => {
      const run = generation!;
      const audio = this.synthesize(sentence, run, voice.id);
      audio.catch(() => {});
      const start = spoken;
      spoken += sentence.length;
      const chunkIndex = index++;
      playback = playback.then(async () => {
        try {
          const ready = await audio;
          if (!ready || dead || run !== this.generation) {
            return;
          }
          streamOpts?.onProgress?.({
            chunkText: sentence,
            streamRange: {start, end: start + sentence.length},
            chunkIndex,
          } as Parameters<NonNullable<StreamOptions['onProgress']>>[0]);
          await this.playAudio(ready);
        } catch (err) {
          failure = failure ?? err;
        }
      });
    };

    const ready = (waitFor ?? Promise.resolve())
      .catch(() => {})
      .then(async () => {
        if (dead) {
          return;
        }
        await ttsRuntime.acquire(this, async () => {});
        if (dead) {
          return;
        }
        generation = this.generation;
        pending.splice(0).forEach(enqueue);
      });
    ready.catch(err => {
      console.warn('[chatterbox] could not load:', err);
    });

    const feed = (flush: boolean) => {
      const {sentences, rest} = takeSentences(buffer, flush);
      buffer = rest;
      if (generation === null) {
        pending.push(...sentences);
      } else {
        sentences.forEach(enqueue);
      }
    };

    return {
      appendText: chunk => {
        if (!dead) {
          buffer += chunk;
          feed(false);
        }
      },
      finalize: async () => {
        if (dead) {
          return;
        }
        feed(true);
        await ready;
        await playback;
        if (failure && !dead) {
          throw failure;
        }
      },
      cancel: async () => {
        if (!dead) {
          dead = true;
          await this.stop();
        }
      },
    };
  }

  async stop(): Promise<void> {
    this.generation++;
    await this.context?.stopCompletion().catch(() => {});
    await neuralAudioPlayer.stop();
  }
}
