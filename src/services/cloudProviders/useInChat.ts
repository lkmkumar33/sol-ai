import {modelStore, serverStore} from '../../store';
import {cloudProviderManager} from './CloudProviderManager';
import type {CloudProviderConfig} from './types';

/**
 * The chat's remote-server support adds "/v1/..." itself and speaks the
 * OpenAI format. Returns undefined for providers it cannot talk to.
 */
export const chatServerUrl = (
  config: Pick<CloudProviderConfig, 'kind' | 'baseUrl'>,
): string | undefined => {
  // Gemini's OpenAI-style path has no "/v1" segment, so it does not fit.
  if (config.kind === 'gemini') {
    return undefined;
  }
  return config.baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
};

/** Make this provider's model the one the normal chat screen answers with. */
export async function connectProviderToChat(id: string): Promise<void> {
  const config = (await cloudProviderManager.load()).find(c => c.id === id);
  if (!config) {
    throw new Error('Provider not found.');
  }
  const url = chatServerUrl(config);
  if (!url) {
    throw new Error(
      'Gemini cannot be used in chat yet. Use a Gemini model through OpenRouter.',
    );
  }
  const apiKey = await cloudProviderManager.getApiKey(id);
  if (!apiKey) {
    throw new Error('Add an API key first.');
  }
  const existing = serverStore.servers.find(
    s => s.url === url && s.name === config.name,
  );
  const serverId =
    existing?.id ?? serverStore.addServer({name: config.name, url});
  await serverStore.setApiKey(serverId, apiKey);
  serverStore.addUserSelectedModel(serverId, config.model);

  const model = modelStore.remoteModels.find(
    m => m.serverId === serverId && m.remoteModelId === config.model,
  );
  if (!model) {
    throw new Error('Could not add the model to the chat.');
  }
  await modelStore.selectModel(model);
}
