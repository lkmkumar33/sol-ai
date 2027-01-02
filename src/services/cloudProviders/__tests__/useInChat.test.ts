import {modelStore, serverStore} from '../../../store';
import {cloudProviderManager} from '../CloudProviderManager';
import {chatServerUrlFor} from '../chatUrl';
import {connectProviderToChat} from '../useInChat';

const openai = {
  id: 'openai',
  name: 'OpenAI / GPT',
  kind: 'openai' as const,
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-test',
  enabled: true,
  isPrimary: true,
};

describe('connectProviderToChat', () => {
  it('drops the trailing /v1 but keeps the Gemini address', () => {
    expect(chatServerUrlFor(openai)).toBe('https://api.openai.com');
    expect(
      chatServerUrlFor({
        kind: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/',
      }),
    ).toBe('https://generativelanguage.googleapis.com/v1beta');
  });

  it('asks for a key before connecting', async () => {
    jest.spyOn(cloudProviderManager, 'load').mockResolvedValue([openai]);
    jest.spyOn(cloudProviderManager, 'getApiKey').mockResolvedValue(undefined);
    await expect(connectProviderToChat('openai')).rejects.toThrow('API key');
  });

  it('adds the server and selects the model for chat', async () => {
    jest.spyOn(cloudProviderManager, 'load').mockResolvedValue([openai]);
    jest.spyOn(cloudProviderManager, 'getApiKey').mockResolvedValue('k');
    (serverStore as any).servers = [];
    (serverStore.addServer as jest.Mock) = jest.fn().mockReturnValue('s1');
    (serverStore.setApiKey as jest.Mock) = jest.fn();
    (serverStore.addUserSelectedModel as jest.Mock) = jest.fn();
    const model = {serverId: 's1', remoteModelId: 'gpt-test'};
    Object.defineProperty(modelStore, 'remoteModels', {
      configurable: true,
      get: () => [model],
    });
    (modelStore.selectModel as jest.Mock) = jest.fn();

    await connectProviderToChat('openai');

    expect(serverStore.addServer).toHaveBeenCalledWith({
      name: 'OpenAI / GPT',
      url: 'https://api.openai.com',
    });
    expect(modelStore.selectModel).toHaveBeenCalledWith(model);
  });
});
