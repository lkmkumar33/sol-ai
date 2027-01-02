import {NativeModules} from 'react-native';

import {getThermalStatus} from '../thermal';

describe('getThermalStatus', () => {
  const original = NativeModules.VoiceCapture;
  afterEach(() => {
    NativeModules.VoiceCapture = original;
  });

  it('reports what Android says', async () => {
    NativeModules.VoiceCapture = {thermalStatus: async () => 3};
    await expect(getThermalStatus()).resolves.toBe(3);
  });

  it('reads as normal when the phone cannot tell', async () => {
    NativeModules.VoiceCapture = undefined;
    await expect(getThermalStatus()).resolves.toBe(0);
    NativeModules.VoiceCapture = {
      thermalStatus: async () => {
        throw new Error('no sensor');
      },
    };
    await expect(getThermalStatus()).resolves.toBe(0);
  });
});
