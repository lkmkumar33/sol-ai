import React, {useContext, useState} from 'react';
import {Alert, View} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {keepLocalCopy, pick, types} from '@react-native-documents/picker';

import {useTheme} from '../../hooks';
import {VoiceCopyUnsupportedError, VoiceSampleError} from '../../services/tts';
import {ttsStore} from '../../store';
import {L10nContext} from '../../utils';
import {createStyles} from './styles';

/** Lets the user copy a voice from a WAV file into Chatterbox. */
export const MyVoiceButton: React.FC = () => {
  const l10n = useContext(L10nContext);
  const styles = createStyles(useTheme());
  const [busy, setBusy] = useState(false);
  const text = l10n.voiceAndSpeech;

  const messageFor = (err: unknown): string => {
    if (err instanceof VoiceCopyUnsupportedError) {
      return text.myVoiceUnsupported;
    }
    if (err instanceof VoiceSampleError) {
      return {
        format: text.myVoiceBadFormat,
        length: text.myVoiceBadLength,
        silent: text.myVoiceSilent,
      }[err.problem];
    }
    return text.myVoiceFailed;
  };

  const importSample = async () => {
    try {
      const [file] = await pick({type: types.audio});
      const [copy] = await keepLocalCopy({
        files: [{uri: file.uri, fileName: 'voice-sample.wav'}],
        destination: 'cachesDirectory',
      });
      if (copy.status !== 'success') {
        throw new Error(copy.copyError);
      }
      setBusy(true);
      await ttsStore.importMyVoice(copy.localUri);
      Alert.alert(text.myVoiceSaved);
    } catch (err) {
      // Closing the file picker is not an error.
      if ((err as {code?: string})?.code === 'OPERATION_CANCELED') {
        return;
      }
      console.warn('[MyVoiceButton] import failed:', err);
      Alert.alert(messageFor(err));
    } finally {
      setBusy(false);
    }
  };

  const confirm = () =>
    Alert.alert(text.myVoiceConsentTitle, text.myVoiceConsentBody, [
      {text: text.engineRemoveCancel, style: 'cancel'},
      {text: text.myVoiceConsentAgree, onPress: () => importSample()},
    ]);

  return (
    <View style={styles.engineGroupBody}>
      <Text style={styles.engineGroupHintText}>{text.myVoiceHint}</Text>
      <Button
        mode="outlined"
        onPress={confirm}
        loading={busy}
        disabled={busy}
        testID="tts-my-voice-button">
        {text.myVoiceButton}
      </Button>
    </View>
  );
};
