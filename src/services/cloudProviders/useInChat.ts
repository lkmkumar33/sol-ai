import {modelStore, serverStore} from '../../store';
import {chatServerUrlFor} from './chatUrl';
import {cloudProviderManager, isLocalUrl} from './CloudProviderManager';

/** Make this provider's model the one the normal chat screen answers with. */
export async function connectProviderToChat(id: string): Promise<void> {
  const config = (await cloudProviderManager.load()).find(c => c.id === id);
  if (!config) {
    throw new Error('Provider not found.');
  }
  const url = chatServerUrlFor(config);
  const apiKey = await cloudProviderManager.getApiKey(id);
  if (!apiKey && !isLocalUrl(config.baseUrl)) {
    throw new Error('Add an API key first.');
  }
  const existing = serverStore.servers.find(
    s => s.url === url && s.name === config.name,
  );
  const serverId =
    existing?.id ?? serverStore.addServer({name: config.name, url});
  if (apiKey) {
    await serverStore.setApiKey(serverId, apiKey);
  }
  serverStore.addUserSelectedModel(serverId, config.model);

  const model = modelStore.remoteModels.find(
    m => m.serverId === serverId && m.remoteModelId === config.model,
  );
  if (!model) {
    throw new Error('Could not add the model to the chat.');
  }
  await modelStore.selectModel(model);
}
