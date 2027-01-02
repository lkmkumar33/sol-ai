import React from 'react';
import {Alert} from 'react-native';

import {runInAction} from 'mobx';

import {
  render as baseRender,
  fireEvent,
  waitFor,
} from '../../../../jest/test-utils';

import {VideoStudioScreen} from '../VideoStudioScreen';
import {studioStore, chatSessionStore, modelStore} from '../../../store';
import type {Studio} from '../../../types/studio';
import {LlamaContext} from 'llama.rn';
import {ModelOrigin} from '../../../utils/types';
import {mockLlamaContextParams} from '../../../../jest/fixtures/models';

const render = (ui: React.ReactElement, options: any = {}) =>
  baseRender(ui, {
    withNavigation: true,
    withSafeArea: true,
    withBottomSheetProvider: true,
    ...options,
  });

function makeVideoStudio(overrides: Partial<Studio> = {}): Studio {
  return {
    type: 'local',
    id: 'studio-video-1',
    name: 'Video Studio',
    description: 'Test video studio',
    systemPrompt: '',
    isSystemPromptChanged: false,
    useAIPrompt: false,
    parameterSchema: [],
    parameters: {captureInterval: 1500},
    source: 'local',
    capabilities: {video: true, multimodal: true},
    ...overrides,
  } as Studio;
}

describe('VideoStudioScreen', () => {
  let originalActiveStudioId: PropertyDescriptor | undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset studios
    (studioStore as any).studios = [];
    // Save and reset activeStudioId getter
    originalActiveStudioId = Object.getOwnPropertyDescriptor(
      chatSessionStore,
      'activeStudioId',
    );
  });

  afterEach(() => {
    runInAction(() => {
      modelStore.isMultimodalActive = false;
      modelStore.activeModelId = undefined;
      modelStore.models = [];
    });
    // Restore original activeStudioId getter if it existed
    if (originalActiveStudioId) {
      Object.defineProperty(
        chatSessionStore,
        'activeStudioId',
        originalActiveStudioId,
      );
    }
  });

  it('renders chat view with start-video button and default prompt for a video studio', () => {
    const videoStudio = makeVideoStudio();
    (studioStore as any).studios.push(videoStudio);
    Object.defineProperty(chatSessionStore, 'activeStudioId', {
      get: jest.fn(() => videoStudio.id),
      configurable: true,
    });

    const {getByLabelText, getByDisplayValue} = render(
      <VideoStudioScreen activeStudio={videoStudio} />,
    );

    // Start-video button should be visible (compact button in ChatInput)
    expect(getByLabelText('Start video analysis')).toBeTruthy();

    // Prompt text is controlled by VideoStudioScreen and shown in the input
    expect(getByDisplayValue('What do you see?')).toBeTruthy();
  });

  it('shows an alert when model is not loaded and start is pressed', async () => {
    const videoStudio = makeVideoStudio();
    (studioStore as any).studios.push(videoStudio);
    Object.defineProperty(chatSessionStore, 'activeStudioId', {
      get: jest.fn(() => videoStudio.id),
      configurable: true,
    });

    const alertSpy = jest.spyOn(Alert, 'alert');

    const {getByLabelText} = render(
      <VideoStudioScreen activeStudio={videoStudio} />,
    );

    fireEvent.press(getByLabelText('Start video analysis'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalled();
    });

    // Title should be localized "Model not loaded" string
    const call = (alertSpy.mock.calls[0] || []) as any[];
    expect(call[0]).toContain('Model not loaded');
  });

  it('alerts when multimodal is not enabled even if a model is loaded', async () => {
    const videoStudio = makeVideoStudio();
    (studioStore as any).studios.push(videoStudio);
    Object.defineProperty(chatSessionStore, 'activeStudioId', {
      get: jest.fn(() => videoStudio.id),
      configurable: true,
    });

    // Provide a context so we pass the first guard
    modelStore.context = new LlamaContext(mockLlamaContextParams);

    // Multimodal is not active on the loaded model
    runInAction(() => {
      modelStore.isMultimodalActive = false;
    });

    const alertSpy = jest.spyOn(Alert, 'alert');

    const {getByLabelText} = render(
      <VideoStudioScreen activeStudio={videoStudio} />,
    );

    fireEvent.press(getByLabelText('Start video analysis'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalled();
    });

    // Check the call arguments
    const callArgs = alertSpy.mock.calls[0];
    expect(callArgs[0]).toBe('Multimodal Not Enabled');
    expect(callArgs[1]).toBe(
      'This model does not support image analysis. Please load a multimodal model.',
    );
    expect(callArgs[2]).toEqual(expect.any(Array));
  });

  it('starts camera when multimodal is enabled, allows interval change, and closes back to chat', async () => {
    const videoStudio = makeVideoStudio();
    (studioStore as any).studios.push(videoStudio);
    Object.defineProperty(chatSessionStore, 'activeStudioId', {
      get: jest.fn(() => videoStudio.id),
      configurable: true,
    });

    // Provide a loaded context
    modelStore.context = new LlamaContext(mockLlamaContextParams);

    // Allow multimodal
    runInAction(() => {
      modelStore.models = [
        {id: 'model-1', origin: ModelOrigin.PRESET, supportsMultimodal: true},
      ] as any;
      modelStore.activeModelId = 'model-1';
      modelStore.isMultimodalActive = true;
    });

    const {getByLabelText, getByTestId, queryByTestId} = render(
      <VideoStudioScreen activeStudio={videoStudio} />,
    );

    // Start camera
    fireEvent.press(getByLabelText('Start video analysis'));

    // EmbeddedVideoView visible (close button present)
    await waitFor(() => expect(getByTestId('close-button')).toBeTruthy());

    // Increase interval -> studioStore.updateStudio called with new interval
    fireEvent.press(getByTestId('increase-interval-button'));
    await waitFor(() => {
      expect(studioStore.updateStudio).toHaveBeenCalledWith(
        videoStudio.id,
        expect.objectContaining({
          parameters: expect.objectContaining({captureInterval: 2000}),
        }),
      );
    });

    // Close camera
    fireEvent.press(getByTestId('close-button'));

    await waitFor(() => {
      expect(queryByTestId('close-button')).toBeNull();
      expect(getByLabelText('Start video analysis')).toBeTruthy();
    });
  });

  describe('under the generation lease', () => {
    function openCamera() {
      const videoStudio = makeVideoStudio();
      (studioStore as any).studios.push(videoStudio);
      Object.defineProperty(chatSessionStore, 'activeStudioId', {
        get: jest.fn(() => videoStudio.id),
        configurable: true,
      });
      modelStore.context = new LlamaContext(mockLlamaContextParams);
      runInAction(() => {
        modelStore.models = [
          {id: 'model-1', origin: ModelOrigin.PRESET, supportsMultimodal: true},
        ] as any;
        modelStore.activeModelId = 'model-1';
        modelStore.isMultimodalActive = true;
        modelStore.engine = {
          completion: jest.fn(),
          stopCompletion: jest.fn(),
        };
      });
      return render(<VideoStudioScreen activeStudio={videoStudio} />);
    }

    afterEach(() => {
      runInAction(() => {
        modelStore.engine = undefined;
      });
      delete (modelStore as any).startImageCompletion;
    });

    it('closing the camera aborts the running generation', async () => {
      const {getByLabelText, getByTestId} = openCamera();
      fireEvent.press(getByLabelText('Start video analysis'));
      await waitFor(() => expect(getByTestId('close-button')).toBeTruthy());

      fireEvent.press(getByTestId('close-button'));

      expect(modelStore.abortActiveGeneration).toHaveBeenCalledTimes(1);
    });

    it('drops a frame that arrives while a generation holds the lease', async () => {
      (modelStore as any).startImageCompletion = jest.fn();
      const {getByLabelText, getByTestId, UNSAFE_root} = openCamera();
      fireEvent.press(getByLabelText('Start video analysis'));
      await waitFor(() => expect(getByTestId('close-button')).toBeTruthy());
      const capture = (frame: string) =>
        UNSAFE_root.findAll(
          node => typeof node.props.onCapture === 'function',
        )[0].props.onCapture(frame);
      const held = modelStore.tryAcquireGeneration();

      await capture('data:frame');
      expect((modelStore as any).startImageCompletion).not.toHaveBeenCalled();

      held!.end();
      await capture('data:frame');
      expect((modelStore as any).startImageCompletion).toHaveBeenCalledTimes(1);
    });
  });
});
