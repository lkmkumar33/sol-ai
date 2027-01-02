import {fromByteArray} from 'base64-js';
import {when} from 'mobx';

import {energyVad, int16PcmToFloat32, whisperAsrEngine} from '../asr';
import type {AsrTier, AsrTranscript} from '../asr';
import {getEngine, ttsRuntime} from '../tts';
import {asrStore, chatSessionStore, ttsStore} from '../../store';
import {vtrace} from '../../utils/voiceTrace';

import type {
  VoiceEngine,
  VoiceTurn,
  VoiceTurnEvents,
  VoiceTurnOutcome,
  VoiceTurnPort,
} from './types';

const findTurn = (turnId: string) => {
  for (const session of chatSessionStore.sessions) {
    const message = session.messages.find(m => m.id === turnId);
    if (message) {
      return {sessionId: session.id, message};
    }
  }
  return null;
};

/**
 * Whisper, then the chat model through the normal send path, then TTS.
 * The prepared Whisper tier and the voice's engine stay resident from
 * `prepare` to `release`.
 */
export class CascadeVoiceEngine implements VoiceEngine {
  readonly id = 'cascade';
  private tier: AsrTier | null = null;
  private decoding: Promise<void> | null = null;
  private drafting = false;

  async prepare(tier: AsrTier): Promise<void> {
    this.tier = tier;
    const started = Date.now();
    await whisperAsrEngine.preload(tier);
    const whisperLoaded = Date.now();
    const voice = ttsStore.currentVoice;
    if (voice) {
      await ttsRuntime.acquire(getEngine(voice.engine), async () => {});
    }
    if (__DEV__) {
      console.log(
        `[voiceMode] prepare: whisper ${whisperLoaded - started} ms, voice ${
          Date.now() - whisperLoaded
        } ms`,
      );
    }
  }

  async release(): Promise<void> {
    this.tier = null;
    await whisperAsrEngine.release();
    if (!ttsStore.streamsReplies) {
      await ttsRuntime.release();
    }
  }

  async draft(pcm: Uint8Array): Promise<string> {
    if (!this.tier) {
      return '';
    }
    this.drafting = true;
    try {
      return (await this.decode(pcm)).text.trim();
    } catch (err) {
      console.warn('[voiceMode] live caption failed:', err);
      return '';
    } finally {
      this.drafting = false;
    }
  }

  cancelDraft(): void {
    if (this.drafting) {
      whisperAsrEngine.cancelTranscription().catch(err => {
        console.warn('[voiceMode] cancel caption failed:', err);
      });
    }
  }

  /** Whisper runs one decode at a time, so decodes wait their turn. */
  private decode(pcm: Uint8Array): Promise<AsrTranscript> {
    const run = async () => {
      if (!this.tier) {
        throw new Error('voice engine not prepared');
      }
      return whisperAsrEngine.transcribe(fromByteArray(pcm), {
        tier: this.tier,
        language: asrStore.spokenLanguage ?? undefined,
      });
    };
    const result = this.decoding ? this.decoding.then(run, run) : run();
    const settled: Promise<void> = result
      .then(
        () => {},
        () => {},
      )
      .then(() => {
        if (this.decoding === settled) {
          this.decoding = null;
        }
      });
    this.decoding = settled;
    return result;
  }

  runTurn(
    utterance: Uint8Array,
    port: VoiceTurnPort,
    on: VoiceTurnEvents,
    draft?: Promise<string | null>,
  ): VoiceTurn {
    let aborted = false;
    let turnId: string | null = null;
    let sending: Promise<void> | null = null;
    let interrupting: Promise<void> | null = null;
    let finished = false;
    let commanding = false;

    const interrupt = (): Promise<void> => {
      if (finished) {
        return Promise.resolve();
      }
      interrupting ??= (async () => {
        aborted = true;
        vtrace('turn.interrupt', {sending: !!sending, turnId});
        if (commanding) {
          // The user spoke over the spoken result.
          await ttsStore.stop('interrupt').catch(() => {});
          return;
        }
        if (!sending) {
          await whisperAsrEngine.cancelTranscription().catch(err => {
            console.warn('[voiceMode] cancel transcription failed:', err);
          });
          return;
        }
        const stopping = ttsStore.stop('interrupt').catch(() => {});
        port.stop();
        await sending.catch(() => {});
        await stopping;
      })();
      return interrupting;
    };

    const run = async (): Promise<VoiceTurnOutcome> => {
      const vad = energyVad(int16PcmToFloat32(utterance));
      vtrace('vad', {
        passed: vad.passed,
        voicedMs: vad.voicedMs,
        ms: Math.round(vad.durationMs),
      });
      if (!vad.passed) {
        return 'empty';
      }
      let heard = (await draft)?.trim() ?? '';
      if (!heard && !aborted) {
        try {
          heard = (await this.decode(utterance)).text;
        } catch (err) {
          if (aborted) {
            return 'interrupted';
          }
          console.warn('[voiceMode] transcribe failed:', err);
          return 'transcribe_failed';
        }
      }
      if (aborted) {
        return 'interrupted';
      }
      const text = heard.trim();
      vtrace('asr', {chars: text.length, fromDraft: draft !== undefined});
      if (!text) {
        return 'empty';
      }
      on.transcribed(text);
      if (port.command) {
        commanding = true;
        const handled = await port.command(
          text,
          () => aborted,
          () => on.speechStarted(),
        );
        commanding = false;
        if (handled) {
          return aborted ? 'interrupted' : 'answered';
        }
        if (aborted) {
          return 'interrupted';
        }
      }
      const stopWatching = when(
        () => {
          const startedId = ttsStore.voiceSpeechStarted;
          return startedId !== null && startedId === turnId;
        },
        () => on.speechStarted(),
      );
      sending = port.send(text, id => {
        turnId = id;
      });
      let sendFailed = false;
      try {
        await sending;
      } catch (err) {
        console.warn('[voiceMode] reply failed:', err);
        sendFailed = true;
      }
      vtrace('turn.sent', {turnId, failed: sendFailed});
      await when(() => ttsStore.playbackState.mode === 'idle');
      vtrace('turn.idle');
      stopWatching();

      if (interrupting) {
        await interrupting;
        return 'interrupted';
      }
      const turn = turnId ? findTurn(turnId) : null;
      if (sendFailed || !turn || turn.message.metadata?.interrupted) {
        return 'reply_failed';
      }
      if (ttsStore.voiceStreamFailed === turnId) {
        return 'speech_failed';
      }
      return 'answered';
    };
    const done = run().finally(() => {
      finished = true;
    });

    return {done, interrupt};
  }
}
