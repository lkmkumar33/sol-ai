import {useCallback, useEffect, useState} from 'react';
import {AppState, type AppStateStatus} from 'react-native';

import {toByteArray} from 'base64-js';
import {comparer, reaction, when} from 'mobx';
import {useFocusEffect} from '@react-navigation/native';
import AudioRecord from '@fugood/react-native-audio-pcm-stream';

import {nextMicLevel} from '../services/voice/micLevel';
import {
  startFullDuplexCapture,
  stopFullDuplexCapture,
} from '../services/voice/fullDuplexCapture';
import {
  onAudioInterruption,
  type AudioInterruptionProps,
} from '@pocketpalai/react-native-speech';

import {
  ASR_BITS_PER_SAMPLE,
  ASR_CHANNELS,
  ASR_CHUNK_BYTES,
  ASR_SAMPLE_RATE,
  readDeviceMemory,
} from '../services/asr';
import type {AsrTier} from '../services/asr';
import {TTS_ENGINE_RUNTIME_BYTES} from '../services/tts';
import {hasVoiceFile} from '../services/tts/voiceFiles';
import {
  Endpointer,
  VOICE_CAPTURE_SETTLE_MS,
  VOICE_MIC_WATCHDOG_MS,
  VOICE_START_TIMEOUT_MS,
  isMicGranted,
  isVoiceModeVoice,
  isVoiceModeVoiceReady,
  voiceMemoryFit,
} from '../services/voice';
import type {
  VoiceEngine,
  VoiceMemoryFit,
  VoiceTurn,
  VoiceTurnEvents,
  VoiceTurnOutcome,
  VoiceTurnPort,
} from '../services/voice';
import {CascadeVoiceEngine} from '../services/voice/cascadeEngine';
import {
  VOICE_DRAFT_INTERVAL_MS,
  VOICE_DRAFT_MAX_MS,
  VOICE_JOINING_WORDS,
  VOICE_UNFINISHED_EXTRA_MS,
  VOICE_PAUSE_MS,
} from '../services/voice/constants';
import {loadSileroVad, type SileroVad} from '../services/voice/sileroVad';
import {getThermalStatus, THERMAL_HOT} from '../services/voice/thermal';
import {
  asrStore,
  chatSessionStore,
  modelStore,
  ttsStore,
  uiStore,
  voiceEntitlement,
  voiceModeStore,
} from '../store';
import type {VoiceError, VoicePhase} from '../store';
import {acquireKeepAwake} from '../utils/keepAwake';
import {ModelOrigin} from '../utils/types';
import {startVoiceTrace, vtrace} from '../utils/voiceTrace';

export type VoiceModeSheet =
  | {kind: 'teaser'}
  | {kind: 'setup'}
  | {kind: 'memory'; fit: VoiceMemoryFit}
  | null;

/** What the chat hands voice mode for the ways out of entry. */
export interface VoiceEntryActions {
  openModelPicker: () => void;
  focusInput: () => void;
}

const noop = () => {};

/** How often the phone's heat is read while the user speaks (ms). */
const HEAT_CHECK_MS = 5000;

const DRAFT_MAX_BYTES = (VOICE_DRAFT_MAX_MS / 1000) * ASR_SAMPLE_RATE * 2;

const FAILURES: Partial<Record<VoiceTurnOutcome, VoiceError>> = {
  transcribe_failed: 'transcribe_failed',
  reply_failed: 'reply_failed',
  speech_failed: 'speech_failed',
};

const warn = (message: string) =>
  uiStore.setChatWarning({
    code: 'unknown',
    message,
    context: 'chat',
    recoverable: true,
    severity: 'error',
  });

const withStartTimeout = (loading: Promise<void>): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('voice mode took too long to start')),
      VOICE_START_TIMEOUT_MS,
    );
  });
  return Promise.race([loading, timeout]).finally(() => clearTimeout(timer));
};

const chatModelSettled = () =>
  modelStore.appState === 'active' &&
  ((!modelStore.isContextLoading && modelStore.contextId !== undefined) ||
    !modelStore.activeModelId);

async function isSetupComplete(): Promise<boolean> {
  return (
    asrStore.isSelectedTierReady &&
    (await isVoiceModeVoiceReady(ttsStore.currentVoice)) &&
    (await isMicGranted())
  );
}

/**
 * One voice session at a time: entry checks, the listening loop, turns, and
 * the exits it can detect itself. ChatScreen also ends the session through
 * `exit` when a video Studio takes over. `session` changes on each entry and
 * exit, so a continuation from an earlier session does nothing.
 */
class VoiceModeController {
  port: VoiceTurnPort;
  focused = false;
  private open = false;
  private setupWait = 0;
  private setupPending = false;
  private disposed = false;
  private session = 0;
  private exiting: Promise<void> | null = null;
  private releaseAwake: (() => void) | null = null;
  private turn: VoiceTurn | null = null;
  private readonly endpointer = new Endpointer();
  private listener: {remove(): void} | null = null;
  private captureSettled: Promise<void> = Promise.resolve();
  private micStarting: Promise<void> | null = null;
  private micWatchdog: ReturnType<typeof setTimeout> | null = null;
  private micRetried = false;
  private pausedByInterruption = false;
  private fullDuplexActive = false;
  /** Bumped by stopCapture, so a mic still waiting to open stays closed. */
  private captureEpoch = 0;
  private fullDuplexStarting: Promise<void> | null = null;
  private bargeInInterrupt: Promise<void> | null = null;
  private turnGeneration = 0;
  private draftId = 0;
  private draftBusy: Promise<string> | null = null;
  private draftAt = 0;
  private heatCheckedAt = 0;
  private vad: SileroVad | null = null;
  private lastDraft: {
    voicedMs: number;
    bytes: number;
    text: Promise<string>;
  } | null = null;
  /** Speech handed to Whisper but not yet sent to the model. */
  private unsent: {pcm: Uint8Array; voicedBytes: number} | null = null;
  private actions: VoiceEntryActions = {
    openModelPicker: noop,
    focusInput: noop,
  };
  private sendingToNewChat = false;
  private readonly turnPort: VoiceTurnPort = {
    send: (text, onTurnCreated) => {
      this.sendingToNewChat = chatSessionStore.activeSessionId == null;
      return this.port
        .send(text, turnId => {
          this.sendingToNewChat = false;
          onTurnCreated(turnId);
        })
        .finally(() => {
          this.sendingToNewChat = false;
        });
    },
    command: async (text, interrupted, speaking) =>
      (await this.port.command?.(text, interrupted, speaking)) ?? false,
    stop: () => this.port.stop(),
  };

  constructor(
    private readonly engine: VoiceEngine,
    port: VoiceTurnPort,
    private readonly showSheet: (sheet: VoiceModeSheet) => void,
  ) {
    this.port = port;
  }

  async requestEntry(actions: VoiceEntryActions): Promise<void> {
    if (this.open || this.disposed || this.setupPending) {
      return;
    }
    this.actions = actions;
    if (this.entryBlocked()) {
      return;
    }
    if (!(await isSetupComplete())) {
      this.showSheet({kind: 'setup'});
      return;
    }
    await this.checkMemoryAndEnter();
  }

  async setupDone(): Promise<void> {
    const wait = ++this.setupWait;
    this.setupPending = true;
    this.showSheet(null);
    let timedOut = false;
    try {
      await when(chatModelSettled, {timeout: VOICE_START_TIMEOUT_MS});
    } catch {
      timedOut = true;
    }
    if (wait === this.setupWait) {
      this.setupPending = false;
    }
    if (
      wait !== this.setupWait ||
      !this.focused ||
      this.disposed ||
      this.open
    ) {
      return;
    }
    if (timedOut) {
      warn(uiStore.l10n.voiceMode.startFailed);
      return;
    }
    await this.checkMemoryAndEnter();
  }

  async checkMemoryAndEnter(): Promise<void> {
    await this.exiting;
    if (this.entryBlocked()) {
      return;
    }
    const voice = ttsStore.currentVoice;
    if (!isVoiceModeVoice(voice) || !(await hasVoiceFile(voice))) {
      this.showSheet({kind: 'setup'});
      return;
    }
    const tier = asrStore.selectedTier;
    const fit = voiceMemoryFit({
      memory: await readDeviceMemory(modelStore),
      chatBytes: modelStore.loadedModelBytes ?? 0,
      sttTier: tier,
      ttsBytes: TTS_ENGINE_RUNTIME_BYTES[voice.engine],
    });
    if (fit.status === 'fits') {
      await this.enter(tier);
    } else {
      this.showSheet({kind: 'memory', fit});
    }
  }

  /** Enters with the tier the memory sheet counted, or re-runs entry if it changed. */
  async continueAnyway(tier: AsrTier): Promise<void> {
    await this.exiting;
    this.showSheet(null);
    if (this.entryBlocked()) {
      return;
    }
    if (asrStore.selectedTier !== tier || !asrStore.isSelectedTierReady) {
      await this.requestEntry(this.actions);
      return;
    }
    await this.enter(tier);
  }

  private entryBlocked(): boolean {
    if (!voiceModeStore.isUnlocked) {
      this.showSheet({kind: 'teaser'});
      return true;
    }
    if (!modelStore.activeModelId) {
      this.actions.openModelPicker();
      return true;
    }
    return modelStore.isContextLoading;
  }

  /**
   * True from a send in a chat that has no session yet until its turn row
   * exists: the session that appears meanwhile is the one this send created.
   */
  get isCreatingChat(): boolean {
    return this.sendingToNewChat;
  }

  getPlus(): void {
    this.showSheet(null);
    const actions = this.actions;
    voiceEntitlement.source.openPaywall({
      onUnlocked: () => this.requestEntry(actions),
    });
  }

  keepTyping(): void {
    this.showSheet(null);
    const {focusInput} = this.actions;
    requestAnimationFrame(() => focusInput());
  }

  chooseSmallerModel(): void {
    this.showSheet(null);
    this.actions.openModelPicker();
  }

  async enter(tier: AsrTier): Promise<void> {
    await this.exiting;
    if (this.open || this.disposed) {
      return;
    }
    this.showSheet(null);
    this.open = true;
    const session = ++this.session;
    startVoiceTrace();
    this.heatCheckedAt = 0;
    if (!this.vad) {
      // Not awaited: until it loads, loudness alone decides.
      void loadSileroVad().then(vad => {
        this.vad = vad;
      });
    }
    ttsStore.setVoiceOutputActive(true, {
      holdFirstChunk: modelStore.activeModel?.origin !== ModelOrigin.REMOTE,
    });
    ttsStore.stop('voice_enter').catch(() => {});
    this.releaseAwake = acquireKeepAwake();
    this.setPhase('starting', 'enter');
    voiceModeStore.setPresentation('full');
    try {
      await withStartTimeout(this.engine.prepare(tier));
    } catch (err) {
      console.warn('[voiceMode] prepare failed:', err);
      if (session === this.session) {
        warn(uiStore.l10n.voiceMode.startFailed);
        this.exit('start_failed');
      }
      return;
    }
    if (session !== this.session) {
      return;
    }
    this.setPhase('listening', 'ready');
    this.startCapture(session);
  }

  /** The chat screen is mounted: sessions may start. */
  attach(): void {
    this.disposed = false;
  }

  /** The chat screen is gone: end any session and start no other until attached. */
  dispose(): void {
    this.disposed = true;
    this.exit('dispose');
  }

  exit(reason: string): Promise<void> {
    if (!this.open) {
      return this.exiting ?? Promise.resolve();
    }
    this.open = false;
    this.session++;
    this.micRetried = false;
    this.pausedByInterruption = false;
    this.setPhase('closed', reason);
    this.stopCapture();
    const turn = this.turn;
    this.turn = null;
    this.exiting = (async () => {
      try {
        if (turn) {
          vtrace('interrupt', {src: 'exit'});
          await turn.interrupt();
        }
      } catch (err) {
        console.warn('[voiceMode] interrupt on exit failed:', err);
      }
      ttsStore.setVoiceOutputActive(false);
      try {
        // Freeing the models blocks the JS thread; let a scroll start first.
        await new Promise<void>(resolve =>
          requestIdleCallback(() => resolve()),
        );
        await this.engine.release();
      } catch (err) {
        console.warn('[voiceMode] release failed:', err);
      }
      this.releaseAwake?.();
      this.releaseAwake = null;
    })();
    return this.exiting;
  }

  tapCloud(): void {
    const phase = voiceModeStore.phase;
    vtrace('tap', {phase, speech: this.endpointer.hasSpeech});
    if (this.pausedByInterruption) {
      this.resumeAfterInterruption('tap');
    } else if (phase === 'listening' && this.endpointer.tap()) {
      this.endUtterance(this.session, 'tap');
    } else if (
      phase === 'transcribing' ||
      phase === 'thinking' ||
      phase === 'speaking'
    ) {
      vtrace('interrupt', {src: 'tap', phase, turn: !!this.turn});
      if (this.turn) {
        voiceModeStore.setInterrupted(true);
        this.turn.interrupt();
      }
    }
  }

  toggleMute(): void {
    const muted = !voiceModeStore.micMuted;
    voiceModeStore.setMicMuted(muted);
    this.pausedByInterruption = false;
    const phase = voiceModeStore.phase;
    if (muted) {
      voiceModeStore.setPartialText('');
      this.stopCapture();
      return;
    }
    this.micRetried = false;
    if (phase === 'speaking' || phase === 'thinking') {
      this.startBargeInCapture(this.session);
    } else if (phase === 'listening') {
      this.startCapture(this.session);
    }
  }

  onAppStateChange(
    previous: string | null | undefined,
    next: AppStateStatus,
  ): void {
    if (!this.open) {
      return;
    }
    if (next === 'background') {
      this.exit('background');
    } else if (next === 'active' && this.pausedByInterruption) {
      this.resumeAfterInterruption('foreground');
    } else if (
      next === 'active' &&
      previous === 'inactive' &&
      voiceModeStore.phase === 'listening'
    ) {
      vtrace('mic.restart', {why: 'foreground'});
      this.stopCapture();
      this.startCapture(this.session);
    }
  }

  /**
   * A call, alarm or Siri took the audio session: stop the mic and any turn,
   * and show the mic as off until `ended`, a cloud tap, the app becoming
   * active, or unmute. `ended` may never come (Android holds focus only while
   * speech plays; iOS skips it after Siri and often after a call), and the
   * session holding it can last minutes, so no watchdog runs meanwhile.
   */
  onAudioInterruption({type}: AudioInterruptionProps): void {
    vtrace('audio.int', {type, open: this.open, phase: voiceModeStore.phase});
    if (!this.open) {
      return;
    }
    if (type === 'began') {
      this.stopCapture();
      if (this.turn) {
        vtrace('interrupt', {src: 'audio_interruption'});
        this.turn.interrupt();
      }
      if (
        (this.turn ||
          voiceModeStore.phase === 'listening' ||
          voiceModeStore.phase === 'starting') &&
        !voiceModeStore.micMuted
      ) {
        this.pausedByInterruption = true;
        voiceModeStore.setMicMuted(true);
      }
      return;
    }
    if (this.pausedByInterruption) {
      this.resumeAfterInterruption('interruption_ended');
    } else if (voiceModeStore.phase === 'listening') {
      vtrace('mic.restart', {why: 'interruption_ended'});
      this.stopCapture();
      this.startCapture(this.session);
    }
  }

  private resumeAfterInterruption(why: string): void {
    vtrace('mic.restart', {why});
    this.pausedByInterruption = false;
    this.micRetried = false;
    voiceModeStore.setMicMuted(false);
    this.stopCapture();
    this.startCapture(this.session);
  }

  private setPhase(phase: VoicePhase, reason: string): void {
    vtrace('phase', {to: phase, from: voiceModeStore.phase, r: reason});
    voiceModeStore.setPhase(phase);
  }

  private isListening(session: number): boolean {
    return (
      session === this.session &&
      voiceModeStore.phase === 'listening' &&
      !voiceModeStore.micMuted
    );
  }

  /** No audio since the mic started: restart it once, then give up. */
  private watchMic(session: number): void {
    this.clearMicWatchdog();
    vtrace('mic.watch');
    this.micWatchdog = setTimeout(() => {
      this.micWatchdog = null;
      if (session !== this.session) {
        return;
      }
      vtrace('mic.watch.fire', {retried: this.micRetried});
      if (this.micRetried) {
        console.warn('[voiceMode] microphone delivered no audio');
        warn(uiStore.l10n.voiceMode.micFailed);
        this.exit('mic_silent');
        return;
      }
      this.micRetried = true;
      this.stopCapture();
      this.startCapture(session);
    }, VOICE_MIC_WATCHDOG_MS);
  }

  private async startCapture(session: number): Promise<void> {
    while (this.micStarting) {
      await this.micStarting;
    }
    const starting = this.openMic(session);
    this.micStarting = starting;
    try {
      await starting;
    } finally {
      if (this.micStarting === starting) {
        this.micStarting = null;
      }
    }
  }

  private async openMic(session: number): Promise<void> {
    if (!this.isListening(session) || this.listener) {
      return;
    }
    await this.captureSettled;
    if (!this.isListening(session) || this.listener) {
      return;
    }
    try {
      await AudioRecord.init({
        sampleRate: ASR_SAMPLE_RATE,
        channels: ASR_CHANNELS,
        bitsPerSample: ASR_BITS_PER_SAMPLE,
        bufferSize: ASR_CHUNK_BYTES,
        wavFile: '',
      });
      if (!this.isListening(session) || this.listener) {
        return;
      }
      this.endpointer.reset();
      this.listener = AudioRecord.on('data', (chunk: string) => {
        if (!this.listener) {
          return;
        }
        this.clearMicWatchdog();
        this.micRetried = false;
        const pcm = toByteArray(chunk);
        voiceModeStore.setMicLevel(
          nextMicLevel(voiceModeStore.micLevel ?? 0, pcm),
        );
        const result = this.hear(pcm);
        if (voiceModeStore.phase === 'transcribing') {
          this.continueIfSpeaking(session);
        } else if (result === 'endpoint') {
          this.endUtterance(session, 'auto');
        }
      });
      AudioRecord.start();
      vtrace('mic.open');
      this.watchMic(session);
    } catch (err) {
      console.warn('[voiceMode] microphone failed:', err);
      vtrace('mic.fail', {err: String(err)});
      if (session === this.session) {
        warn(uiStore.l10n.voiceMode.micFailed);
        this.exit('mic_failed');
      }
    }
  }

  /** The chosen pause, longer when the sentence is clearly unfinished. */
  private pauseMs(): number {
    const chosen = VOICE_PAUSE_MS[voiceModeStore.pauseMode];
    const last = (voiceModeStore.partialText ?? '')
      .trim()
      .split(/\s+/)
      .pop()!
      .replace(/[.,!?…।]+$/, '')
      .toLowerCase();
    return VOICE_JOINING_WORDS.has(last)
      ? Math.min(chosen + VOICE_UNFINISHED_EXTRA_MS, VOICE_PAUSE_MS.long)
      : chosen;
  }

  /** Feeds one mic chunk to the turn detector and the live caption. */
  private hear(pcm: Uint8Array): 'none' | 'endpoint' {
    this.endpointer.hangMs = this.pauseMs();
    void this.vad?.push(pcm);
    const result = this.endpointer.push(pcm, this.vad?.probability);
    const speaking = this.endpointer.hasSpeech;
    voiceModeStore.setUserTurn(
      !speaking ? 'idle' : this.endpointer.isPaused ? 'paused' : 'speaking',
    );
    if (speaking && voiceModeStore.phase === 'listening') {
      this.checkHeat();
      if (!voiceModeStore.phoneHot) {
        this.updateCaption();
      }
    }
    return result;
  }

  /** Live captions are extra work, so a hot phone goes without them. */
  private checkHeat(): void {
    if (Date.now() - this.heatCheckedAt < HEAT_CHECK_MS) {
      return;
    }
    this.heatCheckedAt = Date.now();
    void getThermalStatus().then(status => {
      const hot = status >= THERMAL_HOT;
      voiceModeStore.setPhoneHot(hot);
      if (hot) {
        // A decode already running must not bring the words back.
        this.draftId++;
        voiceModeStore.setPartialText('');
      }
    });
  }

  /** One decode at a time, and only when there is new speech to show. */
  private updateCaption(): void {
    const voicedMs = this.endpointer.voicedMs;
    if (
      !this.engine.draft ||
      this.endpointer.length > DRAFT_MAX_BYTES ||
      this.draftBusy ||
      this.lastDraft?.voicedMs === voicedMs ||
      // New words may wait for the next slot; a pause is decoded at once.
      (!this.endpointer.isPaused &&
        Date.now() - this.draftAt < VOICE_DRAFT_INTERVAL_MS)
    ) {
      return;
    }
    const id = this.draftId;
    this.draftAt = Date.now();
    const text = this.engine.draft(this.endpointer.peek()).catch(() => '');
    this.draftBusy = text;
    this.lastDraft = {voicedMs, bytes: this.endpointer.length, text};
    void text.then(words => {
      if (this.draftBusy === text) {
        this.draftBusy = null;
      }
      if (id === this.draftId && words) {
        voiceModeStore.setPartialText(words);
      }
    });
  }

  /** Forget the caption of an utterance that is over or thrown away. */
  private dropCaption(): void {
    this.draftId++;
    this.draftAt = 0;
    this.lastDraft = null;
    voiceModeStore.setUserTurn('idle');
  }

  private clearMicWatchdog(): void {
    if (this.micWatchdog) {
      vtrace('mic.watch.clear');
      clearTimeout(this.micWatchdog);
      this.micWatchdog = null;
    }
  }

  private stopCapture(): void {
    this.captureEpoch++;
    this.clearMicWatchdog();
    this.endpointer.reset();
    this.vad?.reset();
    this.dropCaption();
    if (this.fullDuplexActive || this.fullDuplexStarting) {
      this.fullDuplexActive = false;
      void this.fullDuplexStarting?.finally(() => stopFullDuplexCapture());
      void stopFullDuplexCapture();
    }
    if (!this.listener) {
      voiceModeStore.setMicLevel(0);
      return;
    }
    this.listener.remove();
    this.listener = null;
    voiceModeStore.setMicLevel(0);
    vtrace('mic.close');
    Promise.resolve(AudioRecord.stop()).catch(() => {});
    this.holdMic(VOICE_CAPTURE_SETTLE_MS);
  }

  /**
   * Opens the native microphone during TTS only when the platform positively
   * confirms hardware/OS echo cancellation. Otherwise the existing half-duplex
   * microphone path remains in place.
   */
  private startBargeInCapture(session: number): void {
    if (
      this.fullDuplexActive ||
      this.fullDuplexStarting ||
      !this.isSessionOpen(session)
    ) {
      return;
    }
    this.endpointer.reset();
    this.vad?.reset();
    const epoch = this.captureEpoch;
    const starting = this.captureSettled
      .then(() =>
        epoch !== this.captureEpoch
          ? false
          : startFullDuplexCapture(ASR_SAMPLE_RATE, ASR_CHUNK_BYTES, chunk =>
              this.onBargeInPcm(session, chunk),
            ),
      )
      .then(active => {
        if (!active) {
          vtrace('barge_in.unavailable');
          return;
        }
        const {phase} = voiceModeStore;
        if (
          !this.isSessionOpen(session) ||
          (phase !== 'thinking' && phase !== 'speaking')
        ) {
          void stopFullDuplexCapture();
          return;
        }
        this.fullDuplexActive = true;
        vtrace('barge_in.ready');
      })
      .finally(() => {
        if (this.fullDuplexStarting === starting) {
          this.fullDuplexStarting = null;
        }
      });
    this.fullDuplexStarting = starting;
  }

  private isSessionOpen(session: number): boolean {
    return session === this.session && this.open && !voiceModeStore.micMuted;
  }

  private onBargeInPcm(session: number, chunk: string): void {
    if (!this.isSessionOpen(session) || !this.fullDuplexActive) {
      return;
    }
    const pcm = toByteArray(chunk);
    voiceModeStore.setMicLevel(nextMicLevel(voiceModeStore.micLevel ?? 0, pcm));
    const endpoint = this.hear(pcm);
    const {phase} = voiceModeStore;
    if (phase === 'transcribing') {
      this.continueIfSpeaking(session);
      return;
    }
    if (
      (phase === 'thinking' || phase === 'speaking') &&
      this.endpointer.hasSpeech
    ) {
      this.interruptForBargeIn(session);
    }
    if (endpoint === 'endpoint') {
      void this.endUtterance(session, 'auto');
    }
  }

  /** The user went on before the words were sent: one sentence, not two. */
  private continueIfSpeaking(session: number): void {
    const earlier = this.unsent;
    if (session !== this.session || !earlier || !this.endpointer.hasSpeech) {
      return;
    }
    this.unsent = null;
    this.turnGeneration++;
    const turn = this.turn;
    this.turn = null;
    vtrace('utt.continue');
    this.endpointer.prepend(earlier.pcm, earlier.voicedBytes);
    this.setPhase('listening', 'continued');
    if (turn) {
      this.bargeInInterrupt = turn.interrupt().catch(error => {
        console.warn('[voiceMode] could not cancel transcription:', error);
      });
    }
  }

  private interruptForBargeIn(session: number): void {
    if (session !== this.session || this.bargeInInterrupt || !this.turn) {
      return;
    }
    const interruptedTurn = this.turn;
    this.turn = null;
    this.turnGeneration++;
    vtrace('interrupt', {src: 'barge_in'});
    voiceModeStore.setPartialText('');
    voiceModeStore.setInterrupted(true);
    this.setPhase('listening', 'barge_in');
    this.bargeInInterrupt = interruptedTurn
      .interrupt()
      .catch(error => {
        console.warn('[voiceMode] barge-in interruption failed:', error);
      })
      .then(() => {});
  }

  /** The next mic start waits at least `ms` from now. */
  private holdMic(ms: number): void {
    const held = new Promise<void>(resolve => setTimeout(resolve, ms));
    this.captureSettled = Promise.all([this.captureSettled, held]).then(
      () => {},
    );
  }

  private async endUtterance(
    session: number,
    by: 'auto' | 'tap',
  ): Promise<void> {
    vtrace('utt.end', {by, voicedMs: this.endpointer.voicedMs});
    // A caption decode of all the speech is the transcript already; an older
    // one is only waited for, so two decodes never overlap.
    // Reuse only if nothing but silence followed it, or quiet words are lost.
    let draft: Promise<string | null> | undefined;
    if (this.lastDraft && this.lastDraft.bytes >= this.endpointer.soundEnd) {
      draft = this.lastDraft.text;
    } else if (this.draftBusy) {
      this.engine.cancelDraft?.();
      draft = this.draftBusy.then(() => null);
    }
    const voicedBytes = this.endpointer.voicedLength;
    const utterance = this.endpointer.take();
    this.unsent = {pcm: utterance, voicedBytes};
    // After a pause the mic stays open, in case the sentence goes on. A tap
    // says the user is done.
    if (by === 'tap') {
      this.stopCapture();
    } else {
      this.dropCaption();
    }
    voiceModeStore.setInterrupted(false);
    this.setPhase('transcribing', by);
    const generation = ++this.turnGeneration;
    const current = () =>
      session === this.session && generation === this.turnGeneration;
    const pendingInterrupt = this.bargeInInterrupt;
    this.bargeInInterrupt = null;
    if (pendingInterrupt) {
      await pendingInterrupt;
    }
    if (!current()) {
      return;
    }
    const events: VoiceTurnEvents = {
      transcribed: () => {
        if (current()) {
          this.unsent = null;
          voiceModeStore.setPartialText('');
          this.setPhase('thinking', 'transcribed');
          if (this.listener) {
            this.stopCapture();
          } else {
            this.endpointer.reset();
          }
          this.startBargeInCapture(session);
        }
      },
      speechStarted: () => {
        if (current()) {
          this.setPhase('speaking', 'speech_started');
          this.startBargeInCapture(session);
        }
      },
    };
    const turn = draft
      ? this.engine.runTurn(utterance, this.turnPort, events, draft)
      : this.engine.runTurn(utterance, this.turnPort, events);
    this.turn = turn;
    turn.done
      .catch((): VoiceTurnOutcome => 'reply_failed')
      .then(outcome => {
        vtrace('turn.done', {outcome, current: current()});
        if (!current()) {
          return;
        }
        this.turn = null;
        this.unsent = null;
        if (this.fullDuplexActive || this.fullDuplexStarting) {
          this.stopCapture();
        }
        voiceModeStore.setPartialText('');
        this.setPhase('listening', outcome);
        const error = FAILURES[outcome];
        if (error) {
          voiceModeStore.setLastError(error);
        }
        this.startCapture(session);
      });
  }
}

/**
 * The single controller of a hands-free voice session in chat, mounted once
 * per chat screen. It alone writes the session phase, mute and error.
 */
export function useVoiceMode({
  port,
  engine,
}: {
  port: VoiceTurnPort;
  engine?: VoiceEngine;
}) {
  const [sheet, setSheet] = useState<VoiceModeSheet>(null);
  const [controller] = useState(
    () =>
      new VoiceModeController(
        engine ?? new CascadeVoiceEngine(),
        port,
        setSheet,
      ),
  );
  controller.port = port;

  useEffect(() => {
    controller.attach();
    const interruptions = onAudioInterruption(event =>
      controller.onAudioInterruption(event),
    );
    let appState = AppState.currentState;
    const subscription = AppState.addEventListener(
      'change',
      (next: AppStateStatus) => {
        const previous = appState;
        appState = next;
        vtrace('app', {from: previous, to: next});
        controller.onAppStateChange(previous, next);
      },
    );
    const disposeChatWatch = reaction(
      () => [
        chatSessionStore.activeSessionId,
        modelStore.activeModelId,
        modelStore.contextId,
      ],
      (
        [sessionId, modelId, contextId],
        [prevSessionId, prevModelId, prevContextId],
      ) => {
        const sessionCreatedBySend =
          prevSessionId == null &&
          sessionId != null &&
          modelId === prevModelId &&
          contextId === prevContextId &&
          controller.isCreatingChat;
        if (!sessionCreatedBySend) {
          controller.exit('chat_changed');
        }
      },
      {equals: comparer.structural},
    );
    return () => {
      interruptions.remove();
      subscription.remove();
      disposeChatWatch();
      controller.dispose();
    };
  }, [controller]);

  useFocusEffect(
    useCallback(() => {
      controller.focused = true;
      return () => {
        controller.focused = false;
        setSheet(current => (current?.kind === 'teaser' ? null : current));
        controller.exit('blur');
      };
    }, [controller]),
  );

  const continueAnyway = useCallback(async () => {
    if (sheet?.kind === 'memory' && sheet.fit.status === 'tight') {
      await controller.continueAnyway(sheet.fit.sttTier);
    }
  }, [controller, sheet]);

  return {
    requestEntry: useCallback(
      (actions: VoiceEntryActions) => controller.requestEntry(actions),
      [controller],
    ),
    getPlus: useCallback(() => controller.getPlus(), [controller]),
    keepTyping: useCallback(() => controller.keepTyping(), [controller]),
    sheet,
    setupDone: useCallback(() => controller.setupDone(), [controller]),
    continueAnyway,
    chooseSmallerModel: useCallback(
      () => controller.chooseSmallerModel(),
      [controller],
    ),
    dismissSheet: useCallback(
      (kind: NonNullable<VoiceModeSheet>['kind']) =>
        setSheet(current => (current?.kind === kind ? null : current)),
      [],
    ),
    tapCloud: useCallback(() => controller.tapCloud(), [controller]),
    toggleMute: useCallback(() => controller.toggleMute(), [controller]),
    end: useCallback(() => controller.exit('end'), [controller]),
  };
}
