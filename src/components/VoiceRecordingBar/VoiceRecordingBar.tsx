import React, {useContext, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import {observer} from 'mobx-react';
import {Text} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {asrStore} from '../../store';
import {L10nContext} from '../../utils';
import {t} from '../../locales';
import {
  ASR_LEVEL_HISTORY,
  ASR_MAX_RECORD_MS,
  ASR_RECORD_WARNING_MS,
} from '../../services/asr';
import {XIcon} from '../../assets/icons';
import {VoiceOrb} from '../VoiceModeView/VoiceOrb';

import {BAR_MIN_HEIGHT, BAR_RANGE, createStyles} from './styles';

/** Below this the waveform level is room noise (about -40 dB), not speech. */
const HEARD_LEVEL = 0.4;
const ORB_SIZE = 200;
/** Levels arrive every 100 ms; holding half a second spans gaps between words. */
const HELD_LEVELS = 5;

const DictationOrb: React.FC = observer(() => {
  const levels = asrStore.inputLevels;
  const latest = Math.max(0, ...levels.slice(-HELD_LEVELS));
  return (
    <VoiceOrb
      visual={
        asrStore.captureState === 'transcribing' ? 'thinking' : 'listening'
      }
      level={latest >= HEARD_LEVEL ? latest : 0}
      size={ORB_SIZE}
    />
  );
});

interface VoiceRecordingBarProps {
  onCancel: () => void;
  onStop: () => void;
}

const LevelBars: React.FC<{
  styles: ReturnType<typeof createStyles>;
  label: string;
}> = observer(({styles, label}) => {
  const levels = asrStore.inputLevels;
  const padding = ASR_LEVEL_HISTORY - levels.length;
  return (
    <View
      style={styles.bars}
      accessible
      accessibilityLabel={label}
      testID="voice-level-bars">
      {Array.from({length: ASR_LEVEL_HISTORY}, (_, i) => {
        const level = i < padding ? 0 : levels[i - padding]!;
        return (
          <View
            key={i}
            style={[styles.bar, {height: BAR_MIN_HEIGHT + level * BAR_RANGE}]}
          />
        );
      })}
    </View>
  );
});

function formatElapsed(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const ElapsedTimer: React.FC<{styles: ReturnType<typeof createStyles>}> =
  observer(({styles}) => {
    const startedAt = asrStore.recordingStartedAt;
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
      const interval = setInterval(() => setNow(Date.now()), 250);
      return () => clearInterval(interval);
    }, []);
    if (startedAt === null) {
      return null;
    }
    const elapsed = Math.max(0, now - startedAt);
    const nearCap = ASR_MAX_RECORD_MS - elapsed <= ASR_RECORD_WARNING_MS;
    return (
      <Text
        variant="labelLarge"
        style={[styles.timer, nearCap && styles.timerWarning]}
        testID="voice-elapsed">
        {formatElapsed(elapsed)}
      </Text>
    );
  });

const LanguageLabel: React.FC<{
  styles: ReturnType<typeof createStyles>;
}> = observer(({styles}) => {
  const l10n = useContext(L10nContext);
  const code = asrStore.spokenLanguage;
  if (!code) {
    return (
      <Text
        variant="labelSmall"
        style={styles.language}
        testID="voice-language">
        {l10n.voiceInput.recordingLanguageAuto}
      </Text>
    );
  }
  return (
    <Pressable
      onPress={() => asrStore.setSpokenLanguage(null)}
      accessibilityRole="button"
      hitSlop={8}
      testID="voice-language-reset">
      <Text
        variant="labelSmall"
        style={styles.language}
        testID="voice-language">
        {t(l10n.voiceInput.recordingLanguage, {code: code.toUpperCase()})}
      </Text>
    </Pressable>
  );
});

/**
 * A dark full screen with the orb while a voice capture is recording or being
 * transcribed. Its controls sit at the bottom: cancel, a live input-level waveform with the elapsed time
 * (or a transcribing label, which says when it waits for the chat reply), and
 * stop. Below them, the spoken language; tapping it resets to auto-detect.
 */
export const VoiceRecordingBar: React.FC<VoiceRecordingBarProps> = observer(
  ({onCancel, onStop}) => {
    const theme = useTheme();
    const l10n = useContext(L10nContext);
    const styles = createStyles(theme);
    const isTranscribing = asrStore.captureState === 'transcribing';

    return (
      <Modal
        visible
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={onCancel}>
        <View style={overlay.root} testID="voice-recording-bar">
          <View style={overlay.stage}>
            <DictationOrb />
          </View>
          <View
            style={[overlay.sheet, {backgroundColor: theme.colors.surface}]}>
            <View style={styles.container}>
              <Pressable
                style={styles.circleButton}
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel={l10n.voiceInput.cancelLabel}
                testID="voice-cancel-button">
                <XIcon width={18} height={18} stroke={theme.colors.onSurface} />
              </Pressable>

              {isTranscribing ? (
                <Text
                  variant="bodyMedium"
                  style={styles.transcribingText}
                  accessibilityLiveRegion="polite"
                  testID="voice-transcribing">
                  {asrStore.waitingForChat
                    ? l10n.voiceInput.waitingForChatLabel
                    : l10n.voiceInput.transcribingLabel}
                </Text>
              ) : (
                <>
                  <LevelBars
                    styles={styles}
                    label={l10n.voiceInput.recordingLabel}
                  />
                  <ElapsedTimer styles={styles} />
                </>
              )}

              {isTranscribing ? (
                <View style={styles.circleButton}>
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.onSurface}
                  />
                </View>
              ) : (
                <Pressable
                  style={styles.circleButton}
                  onPress={onStop}
                  accessibilityRole="button"
                  accessibilityLabel={l10n.voiceInput.stopLabel}
                  testID="voice-stop-button">
                  <View style={styles.stopSquare} />
                </Pressable>
              )}
            </View>
            <LanguageLabel styles={styles} />
          </View>
        </View>
      </Modal>
    );
  },
);

const overlay = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#05030A'},
  stage: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  sheet: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
});
