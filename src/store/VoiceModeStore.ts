import {Platform} from 'react-native';

import {makeAutoObservable} from 'mobx';
import {makePersistable} from 'mobx-persist-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {isPlusUnlocked, openPlus} from '../services/plus/gate';
import {VoiceEntitlement, voiceModeDeviceSupported} from '../services/voice';
import type {VoicePauseMode} from '../services/voice/constants';

import {modelStore} from './ModelStore';

export type VoicePhase =
  | 'closed'
  | 'starting'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'speaking';

export type VoiceError = 'transcribe_failed' | 'reply_failed' | 'speech_failed';

export type VoicePresentation = 'full' | 'bar';

export type VoiceUserTurn = 'idle' | 'speaking' | 'paused';

/**
 * State of the hands-free voice session in chat. `phase`, `micMuted` and
 * `lastError` are written only by `useVoiceMode`; the view and the bar
 * write `presentation`.
 */
export class VoiceModeStore {
  phase: VoicePhase = 'closed';
  micMuted = false;
  /** When the current session opened; the voice view shows only newer turns. */
  openedAt = 0;
  /** How loudly the mic hears speech now, 0 to 1. */
  micLevel = 0;
  presentation: VoicePresentation = 'full';
  /** Live caption of what the user is saying. */
  partialText = '';
  userTurn: VoiceUserTurn = 'idle';
  /** True from a barge-in or tap until the user's next turn is sent. */
  interrupted = false;
  /** The phone is hot, so live captions are paused. */
  phoneHot = false;
  /** How long Sol waits in silence before answering. */
  pauseMode: VoicePauseMode = 'normal';
  lastError: VoiceError | null = null;
  /** E2E builds only: forces the default entitlement either way. */
  unlockOverride: boolean | null = null;
  /** The Settings switch; null follows the device gate. */
  userVoiceModeOverride: boolean | null = null;

  constructor() {
    makeAutoObservable(this, {}, {autoBind: true});
    makePersistable(this, {
      name: 'VoiceModeStore',
      properties: __E2E__
        ? ['userVoiceModeOverride', 'unlockOverride', 'pauseMode']
        : ['userVoiceModeOverride', 'pauseMode'],
      storage: AsyncStorage,
    });
  }

  /** The device meets voice mode's own gate (wider than dictation's). */
  get deviceSupported(): boolean {
    return voiceModeDeviceSupported(modelStore.deviceTier, Platform.OS);
  }

  /**
   * Voice mode is offered on every device unless the user turns it off. This
   * fork drops the device-tier default; the memory check still applies.
   */
  get supported(): boolean {
    return this.userVoiceModeOverride ?? true;
  }

  /** A session is open; changes only when one starts or ends. */
  get isOpen(): boolean {
    return this.phase !== 'closed';
  }

  /** The full voice view covers the chat. */
  get isFullViewOpen(): boolean {
    return this.phase !== 'closed' && this.presentation === 'full';
  }

  get isUnlocked(): boolean {
    return voiceEntitlement.source.isUnlocked();
  }

  /** `useVoiceMode` only. */
  setPhase(phase: VoicePhase): void {
    if (phase !== this.phase) {
      this.lastError = null;
    }
    if (this.phase === 'closed' && phase !== 'closed') {
      this.openedAt = Date.now();
    }
    this.phase = phase;
    if (phase === 'closed') {
      this.micMuted = false;
      this.presentation = 'full';
      this.partialText = '';
      this.userTurn = 'idle';
      this.interrupted = false;
      this.phoneHot = false;
    }
  }

  /** `useVoiceMode` only. */
  setPartialText(text: string): void {
    this.partialText = text;
  }

  /** `useVoiceMode` only. */
  setUserTurn(turn: VoiceUserTurn): void {
    this.userTurn = turn;
  }

  /** `useVoiceMode` only. */
  setInterrupted(interrupted: boolean): void {
    this.interrupted = interrupted;
  }

  /** `useVoiceMode` only. */
  setPhoneHot(hot: boolean): void {
    this.phoneHot = hot;
  }

  setPauseMode(mode: VoicePauseMode): void {
    this.pauseMode = mode;
  }

  /** `useVoiceMode` only. */
  setMicLevel(level: number): void {
    this.micLevel = level;
  }

  /** `useVoiceMode` only. */
  setMicMuted(muted: boolean): void {
    this.micMuted = muted;
  }

  /** `useVoiceMode` only. */
  setLastError(error: VoiceError | null): void {
    this.lastError = error;
  }

  setPresentation(presentation: VoicePresentation): void {
    this.presentation = presentation;
  }

  setUserVoiceModeOverride(enabled: boolean): void {
    this.userVoiceModeOverride = enabled;
  }

  /** E2E drivers only. */
  setUnlockOverride(unlocked: boolean | null): void {
    this.unlockOverride = unlocked;
  }
}

export const voiceModeStore = new VoiceModeStore();

export const voiceEntitlement = new VoiceEntitlement({
  isUnlocked: () => voiceModeStore.unlockOverride ?? isPlusUnlocked(),
  openPaywall: ({onUnlocked}) => openPlus({onUnlocked}),
});
