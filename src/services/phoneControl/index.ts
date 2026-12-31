import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';

import type {PhoneBridge} from './types';

export * from './agent';
export {correctSpeech} from './correct';
export * from './types';
export {completeWithActiveModel} from './modelStep';

export const phoneBridge: PhoneBridge | undefined =
  Platform.OS === 'android' ? NativeModules.SolControl : undefined;

/** Fires when the floating Stop button is pressed. */
export const onPhoneStop = (handler: () => void) =>
  DeviceEventEmitter.addListener('SolControlStop', handler);
