import React from 'react';
import {AccessibilityInfo, BackHandler} from 'react-native';

import {runInAction} from 'mobx';
import * as Reanimated from 'react-native-reanimated';
import {State} from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import {act, fireEvent, render} from '../../../../jest/test-utils';
import {l10n} from '../../../locales';
import {chatSessionStore, voiceModeStore} from '../../../store';
import {assistant, user} from '../../../utils/chat';

import {VoiceModeControlsContext} from '../controls';
import {VOICE_COLORS, VoiceModeView} from '../VoiceModeView';

const strings = l10n.en.voiceMode;
const controls = {tapCloud: jest.fn(), toggleMute: jest.fn(), end: jest.fn()};

const renderView = () =>
  render(
    <VoiceModeControlsContext.Provider value={controls}>
      <VoiceModeView />
    </VoiceModeControlsContext.Provider>,
  );

const setSession = (
  phase: typeof voiceModeStore.phase,
  micMuted = false,
  lastError: typeof voiceModeStore.lastError = null,
) =>
  runInAction(() => {
    Object.assign(voiceModeStore, {phase, micMuted, lastError});
  });

describe('VoiceModeView', () => {
  beforeEach(() => {
    (voiceModeStore as any).reset();
  });

  it.each([
    [
      'starting',
      false,
      strings.startingTitle,
      strings.startingHint,
      'thinking',
    ],
    [
      'listening',
      false,
      strings.listeningTitle,
      strings.listeningHint,
      'still',
    ],
    ['listening', true, strings.mutedTitle, strings.mutedHint, 'muted'],
    [
      'transcribing',
      false,
      strings.thinkingTitle,
      strings.thinkingHint,
      'thinking',
    ],
    [
      'thinking',
      false,
      strings.thinkingTitle,
      strings.thinkingHint,
      'thinking',
    ],
    [
      'speaking',
      false,
      strings.speakingTitle,
      strings.speakingHint,
      'speaking',
    ],
  ] as const)(
    '%s (muted %s) shows its status and cloud',
    (phase, muted, title, hint, visual) => {
      setSession(phase, muted);
      const {getByText, getByTestId} = renderView();
      expect(getByText(title)).toBeTruthy();
      expect(getByText(hint)).toBeTruthy();
      expect(getByTestId(`voice-cloud-${visual}`)).toBeTruthy();
    },
  );

  it.each([
    ['transcribe_failed', strings.errorTranscribe],
    ['reply_failed', strings.errorReply],
    ['speech_failed', strings.errorSpeech],
  ] as const)('shows the %s error as the subtitle', (error, text) => {
    setSession('listening', false, error);
    const {getByTestId} = renderView();
    expect(getByTestId('voice-status-hint')).toHaveTextContent(text);
  });

  it('announces each new status, and an error with it', () => {
    const announce = jest.spyOn(
      AccessibilityInfo,
      'announceForAccessibilityWithOptions',
    );
    setSession('listening');
    renderView();
    expect(announce).toHaveBeenLastCalledWith(strings.listeningTitle, {
      queue: true,
    });

    act(() => setSession('listening', false, 'reply_failed'));
    expect(announce).toHaveBeenLastCalledWith(
      `${strings.listeningTitle}. ${strings.errorReply}`,
      {queue: true},
    );
    announce.mockRestore();
  });

  it('colours an error hint as an error', () => {
    setSession('listening', false, 'speech_failed');
    const {getByTestId} = renderView();
    expect(getByTestId('voice-status-hint')).toHaveStyle({
      color: VOICE_COLORS.error,
    });
  });

  it('routes the cloud, mute and End to the session', () => {
    setSession('listening');
    const {getByTestId} = renderView();

    fireEvent.press(getByTestId('voice-cloud'));
    fireEvent.press(getByTestId('voice-mute'));
    fireEvent.press(getByTestId('voice-end'));

    expect(controls.tapCloud).toHaveBeenCalledTimes(1);
    expect(controls.toggleMute).toHaveBeenCalledTimes(1);
    expect(controls.end).toHaveBeenCalledTimes(1);
  });

  it('presents the mic as one switch that is off while muted', () => {
    setSession('listening', true);
    const {getByLabelText} = renderView();
    const mic = getByLabelText(strings.micSwitchLabel);
    expect(mic.props.accessibilityRole).toBe('switch');
    expect(mic.props.accessibilityState).toEqual({checked: false});
  });

  describe('pulling down', () => {
    const pull = (translationY: number, velocityY = 0) =>
      fireGestureHandler(getByGestureTestId('voice-view-pull'), [
        {state: State.BEGAN, translationY: 0, velocityY: 0},
        {state: State.ACTIVE, translationY: translationY / 2, velocityY},
        {state: State.END, translationY, velocityY},
      ]);
    const finishSlide = (finished: boolean) =>
      act(async () => {
        const calls = (Reanimated.withTiming as jest.Mock).mock.calls;
        calls[calls.length - 1][2](finished);
      });

    it('slides the view away, then shows the bar with the phase unchanged', async () => {
      setSession('speaking');
      renderView();

      pull(120);
      await act(async () => {});
      expect(voiceModeStore.setPresentation).not.toHaveBeenCalled();

      await finishSlide(true);
      expect(voiceModeStore.setPresentation).toHaveBeenCalledWith('bar');
      expect(voiceModeStore.phase).toBe('speaking');
    });

    it('stays open when the slide is cut short', async () => {
      setSession('listening');
      renderView();

      pull(120);
      await finishSlide(false);

      expect(voiceModeStore.setPresentation).not.toHaveBeenCalled();
    });

    it('collapses on a quick flick, however short', async () => {
      setSession('listening');
      renderView();

      pull(30, 1200);
      await finishSlide(true);

      expect(voiceModeStore.setPresentation).toHaveBeenCalledWith('bar');
    });

    it('springs back after a short, slow pull', async () => {
      setSession('listening');
      renderView();

      pull(30, 100);
      await act(async () => {});

      expect(voiceModeStore.setPresentation).not.toHaveBeenCalled();
      expect(Reanimated.withSpring).toHaveBeenCalledWith(0);
    });

    it('with reduced motion, snaps straight to the bar', async () => {
      (Reanimated.useReducedMotion as jest.Mock).mockReturnValue(true);
      setSession('listening');
      renderView();

      pull(120);
      await act(async () => {});

      expect(voiceModeStore.setPresentation).toHaveBeenCalledWith('bar');
      expect(Reanimated.withTiming).not.toHaveBeenCalled();
      (Reanimated.useReducedMotion as jest.Mock).mockReturnValue(false);
    });
  });

  it('a screen reader can show the chat: a button, the escape gesture, a modal view', () => {
    setSession('listening');
    const {getByLabelText, getByTestId} = renderView();

    expect(getByTestId('voice-view').props.accessibilityViewIsModal).toBe(true);
    fireEvent.press(getByLabelText(strings.showChatLabel));
    expect(voiceModeStore.setPresentation).toHaveBeenCalledWith('bar');

    fireEvent(getByTestId('voice-view'), 'accessibilityEscape');
    expect(voiceModeStore.setPresentation).toHaveBeenCalledTimes(2);
  });

  it('Android back collapses to the bar', () => {
    const addListener = jest.spyOn(BackHandler, 'addEventListener');
    setSession('listening');
    renderView();

    const handler = addListener.mock.calls[0][1];
    expect(handler({} as any)).toBe(true);
    expect(voiceModeStore.setPresentation).toHaveBeenCalledWith('bar');
    addListener.mockRestore();
  });

  it('offers a stop button instead of the mic while a reply is in progress', () => {
    setSession('speaking');
    const {getByTestId, queryByTestId} = renderView();
    expect(queryByTestId('voice-mute')).toBeNull();
    fireEvent.press(getByTestId('voice-stop'));
    expect(controls.tapCloud).toHaveBeenCalledTimes(1);
  });

  it('shows the latest exchange of this session, without reasoning or Markdown', () => {
    const text = (id: string, author: {id: string}, body: string, at: number) =>
      ({id, author, type: 'text', text: body, createdAt: at}) as const;
    const messages = [
      // The shape the app really stores for a reply.
      {
        id: '3',
        author: assistant,
        type: 'assistant_turn',
        steps: [{content: '**Yes**, it is.', reasoningContent: 'hidden'}],
        createdAt: 30,
      },
      text('2', user, 'Is it open?', 20),
      text('1', user, 'Old question', 1),
    ];
    const spy = jest
      .spyOn(chatSessionStore, 'currentSessionMessages', 'get')
      .mockReturnValue(messages as any);
    runInAction(() => {
      Object.assign(voiceModeStore, {openedAt: 10});
    });
    setSession('speaking');
    const {getByText, queryByText} = renderView();
    expect(getByText('Is it open?')).toBeTruthy();
    expect(getByText('Yes, it is.')).toBeTruthy();
    expect(queryByText('Old question')).toBeNull();
    spy.mockRestore();
  });

  it('shows no transcript before anything is said', () => {
    setSession('listening');
    const {queryByTestId} = renderView();
    expect(queryByTestId('voice-transcript')).toBeNull();
  });

  it('lights up only while the mic hears speech', () => {
    setSession('listening');
    const {getByTestId, queryByTestId} = renderView();
    expect(queryByTestId('voice-glow-hearing')).toBeNull();

    act(() => voiceModeStore.setMicLevel(0.7));
    expect(getByTestId('voice-glow-hearing')).toBeTruthy();
    expect(getByTestId('voice-cloud-listening')).toBeTruthy();
  });
});
