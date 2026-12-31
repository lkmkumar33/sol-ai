/** Connects spoken phone commands to voice mode: run them and say the result. */
import {AppState} from 'react-native';

import {modelStore, ttsStore} from '../../store';
import {handleSpokenCommand, isHandsFreeOn} from './handsFree';
import {phoneBridge} from './index';

export const runVoiceCommand = async (
  text: string,
  interrupted: () => boolean,
  speaking: () => void,
): Promise<boolean> => {
  if (
    !phoneBridge ||
    !(await isHandsFreeOn()) ||
    !(await phoneBridge.isEnabled())
  ) {
    return false;
  }
  modelStore.disableAutoRelease('phone-control');
  let reply: string | null;
  try {
    reply = await handleSpokenCommand(text, phoneBridge);
  } catch (error) {
    reply = error instanceof Error ? error.message : String(error);
  } finally {
    modelStore.enableAutoRelease('phone-control');
  }
  if (reply === null) {
    return false;
  }
  // Another app coming forward ends voice mode; the answer is still wanted.
  if (!interrupted() || AppState.currentState !== 'active') {
    speaking();
    await ttsStore.play(`phone-${Date.now()}`, reply);
  }
  return true;
};
