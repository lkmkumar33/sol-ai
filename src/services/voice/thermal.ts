import {NativeModules} from 'react-native';

/** Android's PowerManager scale: from this level on, the phone is hot. */
export const THERMAL_HOT = 2;

/**
 * How hot Android says the phone is: 0 normal, 1 warm, 2 and above hot.
 * 0 where the phone or platform can't tell (iOS, Android below 10).
 */
export async function getThermalStatus(): Promise<number> {
  const module = NativeModules.VoiceCapture as
    | {thermalStatus?: () => Promise<number>}
    | undefined;
  try {
    return (await module?.thermalStatus?.()) ?? 0;
  } catch {
    return 0;
  }
}
