import DeviceInfo from 'react-native-device-info';

/**
 * User-Agent for outbound Hugging Face requests (API + model downloads).
 * The `(ai.solai)` token is a fixed attribution key on both platforms.
 */
export const hfUserAgent = (): string =>
  `SolAI/${DeviceInfo.getVersion()} (ai.solai)`;
