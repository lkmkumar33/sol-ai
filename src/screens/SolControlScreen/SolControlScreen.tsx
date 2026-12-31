import React, {useCallback, useEffect, useState} from 'react';
import {
  AppState,
  PermissionsAndroid,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {observer} from 'mobx-react';
import {Button, Switch, Text, TextInput, useTheme} from 'react-native-paper';

import {CosmicScreenHeader} from '../../components/CosmicScreenHeader';
import {
  isHandsFreeOn,
  setHandsFree,
} from '../../services/phoneControl/handsFree';
import {useVoiceCapture} from '../../hooks/useVoiceCapture';
import {
  completeWithActiveModel,
  correctSpeech,
  onPhoneStop,
  phoneBridge,
  runTask,
} from '../../services/phoneControl';
import {asrStore, modelStore} from '../../store';
import {ModelOrigin} from '../../utils/types';

const PHONE_PERMISSIONS = [
  PermissionsAndroid.PERMISSIONS.CALL_PHONE,
  PermissionsAndroid.PERMISSIONS.ANSWER_PHONE_CALLS,
  PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
];

export const SolControlScreen: React.FC = observer(() => {
  const theme = useTheme();
  const [enabled, setEnabled] = useState(false);
  const [command, setCommand] = useState('');
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [permitted, setPermitted] = useState(true);
  const [trusted, setTrusted] = useState(false);
  const [lockButtons, setLockButtons] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [heard, setHeard] = useState('');
  const [handsFree, setHandsFreeOn] = useState(false);
  useEffect(() => {
    isHandsFreeOn().then(setHandsFreeOn);
  }, []);
  const toggleHandsFree = (on: boolean) => {
    setHandsFreeOn(on);
    setHandsFree(on);
  };

  const refresh = useCallback(() => {
    phoneBridge?.isEnabled().then(setEnabled);
    phoneBridge?.callControlsShown().then(setLockButtons);
    Promise.all(PHONE_PERMISSIONS.map(p => PermissionsAndroid.check(p))).then(
      all => setPermitted(all.every(Boolean)),
    );
  }, []);

  useEffect(() => {
    refresh();
    // The user turns the service on in Android settings and comes back.
    const state = AppState.addEventListener('change', refresh);
    const stop = onPhoneStop(() => modelStore.abortActiveGeneration());
    return () => {
      state.remove();
      stop.remove();
    };
  }, [refresh]);

  const voice = useVoiceCapture({
    onTranscript: async text => {
      if (!modelStore.activeModel) {
        setCommand(text.trim());
        return;
      }
      setFixing(true);
      const fixed = await correctSpeech(text.trim(), completeWithActiveModel);
      setHeard(fixed === text.trim() ? '' : text.trim());
      setCommand(fixed);
      setFixing(false);
    },
  });
  const recording = asrStore.captureState === 'recording';

  const model = modelStore.activeModel;
  const cloud = model?.origin === ModelOrigin.REMOTE;

  const run = async () => {
    const goal = command.trim();
    if (!phoneBridge || !goal || running) {
      return;
    }
    setRunning(true);
    setHeard('');
    // Keeps an on-phone model loaded while another app is in front.
    modelStore.disableAutoRelease('phone-control');
    setLines([`You: ${goal}`]);
    const log = (line: string) => setLines(all => [...all, line]);
    try {
      log(
        await runTask(goal, {
          bridge: phoneBridge,
          complete: modelStore.activeModel
            ? completeWithActiveModel
            : undefined,
          log,
          trusted,
        }),
      );
    } catch (error) {
      log(error instanceof Error ? error.message : String(error));
    } finally {
      modelStore.enableAutoRelease('phone-control');
      setRunning(false);
    }
  };

  return (
    <ScrollView
      style={{backgroundColor: theme.colors.background}}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <CosmicScreenHeader
        eyebrow="ASSISTANT"
        title="Phone Control"
        description="Tell Sol what to do. It opens apps, taps, types and scrolls, and asks before anything risky."
        icon="✦"
      />
      {!enabled && (
        <View style={styles.block}>
          <Text>
            Turn on "Sol AI Phone Control" in Android accessibility settings.
          </Text>
          <Button mode="contained" onPress={() => phoneBridge?.openSettings()}>
            Open settings
          </Button>
        </View>
      )}
      {!permitted && (
        <View style={styles.block}>
          <Text>Calls and messages need contacts and phone permission.</Text>
          <Button
            mode="outlined"
            onPress={() =>
              PermissionsAndroid.requestMultiple(PHONE_PERMISSIONS).then(
                refresh,
              )
            }>
            Allow calls and contacts
          </Button>
        </View>
      )}
      <View style={styles.row}>
        <Text style={styles.label}>
          Send messages without asking when the name matches exactly
        </Text>
        <Switch value={trusted} onValueChange={setTrusted} />
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>
          Answer and end call buttons on the lock screen
        </Text>
        <Switch
          value={lockButtons}
          disabled={!permitted}
          onValueChange={async show => {
            await PermissionsAndroid.request(
              PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
            );
            const done = await phoneBridge?.showCallControls(show);
            setLockButtons(show && !!done);
          }}
        />
      </View>
      <Text>
        {!model
          ? 'No model loaded. Only simple commands will work.'
          : cloud
            ? `Cloud model: ${model.name}. Text on your screen is sent to this provider while a task runs.`
            : `On-phone model: ${model.name}. Screen text stays on the phone.`}
      </Text>
      <View style={styles.row}>
        <Switch value={handsFree} onValueChange={toggleHandsFree} />
        <Text>Hands-free in voice mode</Text>
      </View>
      <Text>
        Say "open YouTube" or "call Ravi" in voice mode. Calls and messages wait
        for your "yes". It works while Sol is on screen.
      </Text>
      <TextInput
        mode="outlined"
        label="Command"
        placeholder="YouTube kholo"
        value={command}
        onChangeText={setCommand}
        onSubmitEditing={run}
        testID="phone-control-command"
      />
      {fixing && <Text>Checking what I heard…</Text>}
      {!!heard && (
        <Button
          onPress={() => {
            setCommand(heard);
            setHeard('');
          }}>
          {`Use what I said: ${heard}`}
        </Button>
      )}
      <View style={styles.row}>
        <Button
          mode="outlined"
          icon="microphone"
          disabled={running || !asrStore.isSelectedTierReady}
          onPress={recording ? voice.stop : voice.start}>
          {recording ? 'Stop listening' : 'Speak'}
        </Button>
        <Button
          mode="contained"
          loading={running}
          disabled={!enabled || running || fixing || !command.trim()}
          onPress={run}
          testID="phone-control-run">
          Run
        </Button>
      </View>
      {!asrStore.isSelectedTierReady && (
        <Text>To speak, first set up voice input from the chat mic.</Text>
      )}
      {lines.map((line, i) => (
        <Text key={i} selectable>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  content: {padding: 16, paddingBottom: 32, gap: 12},
  block: {gap: 8},
  row: {flexDirection: 'row', justifyContent: 'space-between', gap: 8},
  label: {flex: 1},
});
