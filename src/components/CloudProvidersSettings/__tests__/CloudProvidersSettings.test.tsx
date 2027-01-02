import React from 'react';
import {Alert} from 'react-native';
import * as Keychain from 'react-native-keychain';

import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {cloudProviderManager} from '../../../services/cloudProviders';
import {connectProviderToChat} from '../../../services/cloudProviders/useInChat';
import {modelStore, serverStore} from '../../../store';
import {CloudProvidersSettings} from '../CloudProvidersSettings';

const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mockStore.set(k, v);
    },
    removeItem: async (k: string) => {
      mockStore.delete(k);
    },
  },
}));

describe('CloudProvidersSettings custom endpoint', () => {
  beforeEach(() => {
    // Not part of the shared keychain mock.
    (Keychain as any).ACCESSIBLE = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device'};
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: [{id: 'model-b'}, {id: 'model-a'}],
          choices: [{message: {content: 'OK'}}],
        }),
    }) as any;
  });

  it('fills a preset, fetches models, picks one and saves', async () => {
    const save = jest.spyOn(cloudProviderManager, 'save');
    const screen = render(<CloudProvidersSettings />);
    fireEvent.press(screen.getByText('Add custom API endpoint'));
    fireEvent.press(screen.getByText('OpenRouter'));
    fireEvent.press(screen.getByText('Check & fetch models'));
    await waitFor(() => screen.getByText(/2 models found/));
    fireEvent.press(screen.getByText('model-a'));
    fireEvent.press(screen.getByText('model-b'));
    fireEvent.changeText(screen.getByTestId('api-key-input'), 'test-key-value');
    fireEvent.press(screen.getByText('Test & save'));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          baseUrl: 'https://openrouter.ai/api/v1',
          model: 'model-a',
          models: ['model-a', 'model-b'],
        }),
      ),
    );
    // The working connection is offered to chat without another step.
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Chat with OpenRouter?',
        expect.any(String),
        expect.any(Array),
      ),
    );
  });

  it('shows why the check failed', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ok: false, status: 401});
    const screen = render(<CloudProvidersSettings />);
    fireEvent.press(screen.getByText('Add custom API endpoint'));
    fireEvent.press(screen.getByText('Claude'));
    fireEvent.press(screen.getByText('Check & fetch models'));
    await waitFor(() => screen.getByText(/401. Check the API key/));
  });

  it('does not send a saved key to a changed address', async () => {
    const getKey = jest.spyOn(cloudProviderManager, 'getApiKey');
    await cloudProviderManager.save({
      id: 'custom-1',
      name: 'x',
      kind: 'openai-compatible',
      baseUrl: 'https://a.example/v1',
      model: 'm',
      enabled: true,
      isPrimary: false,
    });
    getKey.mockClear();
    await cloudProviderManager.listModels({
      id: 'custom-1',
      name: 'x',
      kind: 'openai-compatible',
      baseUrl: 'https://b.example/v1',
      model: 'm',
      enabled: true,
      isPrimary: false,
    });
    expect(getKey).not.toHaveBeenCalled();
  });

  const draft = {
    name: 'x',
    kind: 'openai-compatible' as const,
    baseUrl: 'https://api.example.com/paas/v4',
    model: 'm',
    apiKey: 'test-key-value',
    enabled: true,
    isPrimary: false,
  };

  it('tests the same address chat will use', async () => {
    await cloudProviderManager.testDraft(draft);
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.example.com/paas/v4/chat/completions',
      expect.objectContaining({method: 'POST'}),
    );
  });

  it('reports a rejected key without showing it', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 401,
      text: async () =>
        JSON.stringify({error: {message: 'bad key test-key-value'}}),
    });
    const error = await cloudProviderManager.testDraft(draft).catch(e => e);
    expect(error.message).toMatch(/401/);
    expect(error.message).not.toContain('test-key-value');
  });

  it('offers every chosen model to chat and drops unticked ones', async () => {
    jest.spyOn(cloudProviderManager, 'getApiKey').mockResolvedValue('k');
    const select = jest
      .spyOn(modelStore, 'selectModel')
      .mockResolvedValue(undefined);
    (serverStore as any).servers = [];
    (serverStore as any).userSelectedModels = [
      {serverId: 's1', remoteModelId: 'old'},
    ];
    jest.spyOn(serverStore, 'addServer').mockImplementation((config: any) => {
      serverStore.servers.push({id: 's1', ...config});
      return 's1';
    });
    jest.spyOn(serverStore, 'setApiKey').mockResolvedValue(undefined);
    jest
      .spyOn(serverStore, 'addUserSelectedModel')
      .mockImplementation((serverId: string, remoteModelId: string) => {
        serverStore.userSelectedModels.push({serverId, remoteModelId});
      });
    const drop = jest.spyOn(serverStore, 'removeUserSelectedModel');
    Object.defineProperty(modelStore, 'remoteModels', {
      configurable: true,
      get: () =>
        serverStore.userSelectedModels.map(m => ({
          id: `${m.serverId}/${m.remoteModelId}`,
          ...m,
        })),
    });
    await cloudProviderManager.save({
      id: 'custom-9',
      name: 'Multi',
      kind: 'openai-compatible',
      baseUrl: 'https://m.example/v1',
      model: 'one',
      models: ['one', 'two'],
      apiKey: 'test-key-value',
      enabled: true,
      isPrimary: false,
    });
    await connectProviderToChat('custom-9');

    expect(serverStore.userSelectedModels.map(m => m.remoteModelId)).toEqual(
      expect.arrayContaining(['one', 'two']),
    );
    expect(drop).toHaveBeenCalledWith('s1', 'old');
    expect(select).toHaveBeenCalledWith(
      expect.objectContaining({remoteModelId: 'one'}),
    );
  });
});
