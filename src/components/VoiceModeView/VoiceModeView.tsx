import React, {useCallback, useContext, useEffect, useMemo} from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import {observer} from 'mobx-react';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {scheduleOnRN} from 'react-native-worklets';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';

import {useTheme} from '../../hooks';
import {chatSessionStore, voiceModeStore} from '../../store';
import {L10nContext} from '../../utils';
import {
  ChatIcon,
  CloseIcon,
  MicrophoneIcon,
  MicrophoneOffIcon,
  StopIcon,
} from '../../assets/icons';
import {voiceVisual} from '../VoiceCloud';
import type {VoiceVisual} from '../VoiceCloud';

import {useVoiceModeControls} from './controls';
import {useAnnounceVoiceStatus, voiceStatus} from './status';
import {latestExchange} from './transcript';
import {VoiceOrb} from './VoiceOrb';

const ORB_SIZE = 220;
const ORB_SIZE_SMALL = 130;
const CONTROL_SIZE = 56;
const MAIN_SIZE = 92;
const PULL_DISTANCE = 80;
/** A downward flick this fast (pt/s) collapses the view whatever the distance. */
const FLICK_VELOCITY = 800;
const SLIDE_MS = 220;

/** The voice view is dark in both themes, so its colours are its own. */
export const VOICE_COLORS = {
  background: '#080C17',
  top: '#1A1A24',
  glow: '#FFB02E',
  surface: '#1C2438',
  card: '#151C2E',
  border: '#3A3320',
  text: '#FFFFFF',
  dim: '#B5ACC9',
  accent: '#FFC24B',
  accentSoft: '#FFE3A3',
  error: '#FF8A80',
} as const;

/**
 * Full-screen voice view over the chat. Pulling down or Android back
 * collapses it to the voice bar; the session keeps running.
 */
/**
 * Reads the mic level on its own, so the whole view doesn't redraw with every
 * chunk of audio.
 */
const LiveOrb: React.FC<{visual: VoiceVisual; size: number}> = observer(
  ({visual, size}) => (
    <VoiceOrb
      visual={visual}
      level={voiceModeStore.micLevel ?? 0}
      size={size}
    />
  ),
);

export const VoiceModeView: React.FC = observer(() => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const insets = useSafeAreaInsets();
  const {tapCloud, toggleMute, end} = useVoiceModeControls();
  const {phase, micMuted, lastError} = voiceModeStore;
  const visual = voiceVisual(phase, micMuted);
  const status = voiceStatus(phase, micMuted, lastError, l10n.voiceMode);
  const {partialText, userTurn, interrupted, pauseMode, phoneHot} =
    voiceModeStore;
  const listening = phase === 'listening' && !micMuted;
  const heading = !listening
    ? status.title
    : userTurn === 'speaking'
      ? l10n.voiceMode.userSpeakingTitle
      : userTurn === 'paused'
        ? l10n.voiceMode.userPausedTitle
        : interrupted
          ? l10n.voiceMode.interruptedTitle
          : status.title;
  const caption =
    partialText !== '' && (listening || phase === 'transcribing')
      ? partialText
      : '';
  const {hint} = status;
  useAnnounceVoiceStatus(status, true);
  const exchange = latestExchange(
    chatSessionStore.currentSessionMessages ?? [],
    voiceModeStore.openedAt ?? 0,
  );
  const busy =
    phase === 'transcribing' || phase === 'thinking' || phase === 'speaking';
  const orbSize = exchange || caption ? ORB_SIZE_SMALL : ORB_SIZE;
  const transcriptRef =
    React.useRef<React.ComponentRef<typeof ScrollView>>(null);

  const collapse = useCallback(() => voiceModeStore.setPresentation('bar'), []);

  const {height} = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(reduceMotion ? 0 : height);

  useEffect(() => {
    if (!reduceMotion) {
      offset.value = withTiming(0, {duration: SLIDE_MS});
    }
  }, [offset, reduceMotion]);

  const dragStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      offset.value,
      [0, height],
      [1, 0.4],
      Extrapolation.CLAMP,
    ),
    transform: [
      {translateY: offset.value},
      {
        scale: interpolate(
          offset.value,
          [0, height],
          [1, 0.94],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        collapse();
        return true;
      },
    );
    return () => subscription.remove();
  }, [collapse]);

  const pullDown = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(15)
        .withTestId('voice-view-pull')
        .onUpdate(event => {
          if (!reduceMotion) {
            offset.value = Math.max(0, event.translationY);
          }
        })
        .onEnd(event => {
          const collapses =
            event.translationY > PULL_DISTANCE ||
            event.velocityY > FLICK_VELOCITY;
          if (!collapses) {
            if (!reduceMotion) {
              offset.value = withSpring(0);
            }
            return;
          }
          if (reduceMotion) {
            scheduleOnRN(collapse);
            return;
          }
          offset.value = withTiming(height, {duration: SLIDE_MS}, finished => {
            if (finished) {
              scheduleOnRN(collapse);
            }
          });
        }),
    [collapse, height, offset, reduceMotion],
  );

  const mainIcon = {width: 32, height: 32, color: VOICE_COLORS.text};

  return (
    <Animated.View
      style={[
        dragStyle,
        styles.root,
        {
          backgroundColor: VOICE_COLORS.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + theme.spacing.xl,
        },
      ]}
      accessibilityViewIsModal
      onAccessibilityEscape={collapse}
      testID="voice-view">
      <StatusBar barStyle="light-content" />
      <LinearGradient
        colors={[VOICE_COLORS.top, VOICE_COLORS.background]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <GestureDetector gesture={pullDown}>
        <View
          style={[styles.upper, !exchange && styles.fill]}
          collapsable={false}>
          <View style={styles.handle} />
          <View style={styles.pill}>
            <Text
              testID="voice-title"
              style={[theme.typography.titleS, styles.text]}>
              {heading}
            </Text>
          </View>
          <View style={[styles.center, !exchange && styles.fill]}>
            <Pressable
              onPress={tapCloud}
              accessibilityRole="button"
              accessibilityLabel={l10n.voiceMode.cloudLabel}
              accessibilityHint={hint}
              testID="voice-cloud">
              <LiveOrb visual={visual} size={orbSize} />
            </Pressable>
            <Text
              testID="voice-status-hint"
              style={[
                theme.typography.bodyS,
                styles.hint,
                status.isError ? styles.error : styles.dim,
              ]}>
              {hint}
            </Text>
          </View>
        </View>
      </GestureDetector>

      {caption !== '' && (
        <View style={styles.live} testID="voice-live-caption">
          <Text style={[theme.typography.captionM, styles.dim]}>
            {l10n.voiceMode.youLabel}
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            style={[theme.typography.titleM, styles.text]}>
            {caption}
          </Text>
        </View>
      )}

      {!exchange && !caption && listening && (
        <Text
          testID="voice-caption-placeholder"
          style={[theme.typography.bodyS, styles.hint, styles.dim]}>
          {l10n.voiceMode.captionHint}
        </Text>
      )}

      {exchange && !caption && (
        <ScrollView
          ref={transcriptRef}
          testID="voice-transcript"
          style={styles.fill}
          contentContainerStyle={styles.transcript}
          onContentSizeChange={() =>
            transcriptRef.current?.scrollToEnd({animated: !reduceMotion})
          }>
          <Text style={[theme.typography.captionM, styles.dim]}>
            {l10n.voiceMode.youLabel}
          </Text>
          <Text style={[theme.typography.titleM, styles.text]}>
            {exchange.you}
          </Text>
          {exchange.reply !== '' && (
            <View style={styles.card}>
              <Text style={[theme.typography.captionM, styles.dim]}>
                {l10n.voiceMode.replyLabel}
              </Text>
              <Text style={[theme.typography.titleM, styles.text]}>
                {exchange.reply}
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      {busy && (
        <Pressable
          onPress={tapCloud}
          accessibilityRole="button"
          testID="voice-interrupt"
          style={styles.interrupt}>
          <Text style={[theme.typography.titleS, styles.text]}>
            {l10n.voiceMode.interruptButton}
          </Text>
        </Pressable>
      )}

      {listening && phoneHot && (
        <Text
          testID="voice-phone-hot"
          style={[theme.typography.bodyS, styles.hint, styles.dim]}>
          {l10n.voiceMode.phoneHot}
        </Text>
      )}

      {listening && (
        <View style={styles.pauses} testID="voice-pause-modes">
          {(['fast', 'normal', 'patient', 'long'] as const).map(mode => (
            <Pressable
              key={mode}
              onPress={() => voiceModeStore.setPauseMode(mode)}
              accessibilityRole="radio"
              accessibilityState={{checked: pauseMode === mode}}
              testID={`voice-pause-${mode}`}
              style={[styles.chip, pauseMode === mode && styles.chipOn]}>
              <Text style={[theme.typography.captionM, styles.text]}>
                {l10n.voiceMode.pauseModes[mode]}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.controls}>
        <Pressable
          onPress={collapse}
          accessibilityRole="button"
          accessibilityLabel={l10n.voiceMode.showChatLabel}
          testID="voice-view-collapse"
          style={styles.control}>
          <ChatIcon width={24} height={24} stroke={VOICE_COLORS.text} />
        </Pressable>
        <View style={styles.ring}>
          {busy ? (
            <Pressable
              onPress={tapCloud}
              accessibilityRole="button"
              accessibilityLabel={l10n.voiceMode.stopLabel}
              testID="voice-stop"
              style={styles.main}>
              <StopIcon width={32} height={32} stroke={VOICE_COLORS.text} />
            </Pressable>
          ) : (
            <Pressable
              onPress={toggleMute}
              accessibilityRole="switch"
              accessibilityLabel={l10n.voiceMode.micSwitchLabel}
              accessibilityState={{checked: !micMuted}}
              testID="voice-mute"
              style={[styles.main, micMuted && styles.mainMuted]}>
              {micMuted ? (
                <MicrophoneOffIcon {...mainIcon} />
              ) : (
                <MicrophoneIcon {...mainIcon} />
              )}
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={end}
          accessibilityRole="button"
          accessibilityLabel={l10n.voiceMode.endLabel}
          testID="voice-end"
          style={styles.control}>
          <CloseIcon width={24} height={24} fill={VOICE_COLORS.text} />
        </Pressable>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    elevation: 10,
  },
  fill: {flex: 1},
  upper: {alignItems: 'center', alignSelf: 'stretch'},
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    marginTop: 12,
    backgroundColor: VOICE_COLORS.border,
  },
  pill: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: VOICE_COLORS.glow,
    backgroundColor: VOICE_COLORS.surface,
  },
  center: {alignItems: 'center', justifyContent: 'center'},
  text: {color: VOICE_COLORS.text},
  dim: {color: VOICE_COLORS.dim},
  error: {color: VOICE_COLORS.error},
  hint: {textAlign: 'center', paddingHorizontal: 24},
  transcript: {padding: 20, gap: 8},
  card: {
    marginTop: 12,
    padding: 16,
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: VOICE_COLORS.border,
    backgroundColor: VOICE_COLORS.card,
  },
  live: {flex: 1, padding: 20, gap: 8},
  interrupt: {
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: VOICE_COLORS.glow,
    backgroundColor: VOICE_COLORS.surface,
  },
  pauses: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: VOICE_COLORS.border,
  },
  chipOn: {
    borderColor: VOICE_COLORS.glow,
    backgroundColor: VOICE_COLORS.surface,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 32,
    paddingTop: 12,
  },
  control: {
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    borderRadius: CONTROL_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: VOICE_COLORS.surface,
  },
  ring: {
    padding: 6,
    borderRadius: (MAIN_SIZE + 12) / 2,
    backgroundColor: VOICE_COLORS.accentSoft,
  },
  main: {
    width: MAIN_SIZE,
    height: MAIN_SIZE,
    borderRadius: MAIN_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: VOICE_COLORS.accent,
  },
  mainMuted: {backgroundColor: VOICE_COLORS.surface},
});
