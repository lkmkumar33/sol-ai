import {NativeEventEmitter, NativeModules} from 'react-native';

type VoiceCaptureModule = {
  start(
    sampleRate: number,
    chunkBytes: number,
  ): Promise<{aecEnabled?: boolean}>;
  stop(): Promise<void> | void;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
};

type VoiceCaptureData = {data: string};

const nativeCapture = NativeModules.VoiceCapture as
  | VoiceCaptureModule
  | undefined;

let activeSubscription: {remove(): void} | null = null;
let captureGeneration = 0;

/**
 * Starts a native microphone stream only when the native layer confirms that
 * platform echo cancellation is active. A generation guard prevents a late
 * native start from resurrecting capture after a session has stopped.
 */
export async function startFullDuplexCapture(
  sampleRate: number,
  chunkBytes: number,
  onPcm: (base64Pcm: string) => void,
): Promise<boolean> {
  if (!nativeCapture) {
    return false;
  }

  const generation = ++captureGeneration;
  activeSubscription?.remove();
  activeSubscription = null;
  const emitter = new NativeEventEmitter(nativeCapture as never);
  const subscription = emitter.addListener(
    'voiceCaptureData',
    (...args: readonly Object[]) => {
      const event = args[0] as VoiceCaptureData;
      if (generation === captureGeneration) {
        onPcm(event.data);
      }
    },
  );

  try {
    const result = await nativeCapture.start(sampleRate, chunkBytes);
    if (generation !== captureGeneration || result?.aecEnabled !== true) {
      subscription.remove();
      await nativeCapture.stop();
      return false;
    }
    activeSubscription = subscription;
    return true;
  } catch (error) {
    subscription.remove();
    console.warn(
      '[voiceMode] native echo-cancelled capture unavailable:',
      error,
    );
    return false;
  }
}

export async function stopFullDuplexCapture(): Promise<void> {
  captureGeneration++;
  activeSubscription?.remove();
  activeSubscription = null;
  try {
    await nativeCapture?.stop();
  } catch (error) {
    console.warn('[voiceMode] native capture stop failed:', error);
  }
}
