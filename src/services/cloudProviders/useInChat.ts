import {Alert} from 'react-native';

import {modelStore, serverStore} from '../../store';
import {chatServerUrlFor} from './chatUrl';
import {cloudProviderManager, isLocalUrl} from './CloudProviderManager';
import {modelsOf} from './models';
import type {CloudProviderConfig} from './types';

// Connections with the same name and address share one chat server.
const serverFor = (config: CloudProviderConfig) =>
  serverStore.servers.find(
    s => s.url === chatServerUrlFor(config) && s.name === config.name,
  );
const sharing = (all: CloudProviderConfig[], config: CloudProviderConfig) =>
  all.filter(
    c =>
      c.name === config.name &&
      chatServerUrlFor(c) === chatServerUrlFor(config),
  );

/** Takes a removed connection's models out of the chat's model list. */
export async function disconnectFromChat(
  removed: CloudProviderConfig,
): Promise<void> {
  const server = serverFor(removed);
  // A switched-off connection counts as gone.
  const left = (await cloudProviderManager.load()).filter(
    c => c.enabled && c.id !== removed.id,
  );
  if (!server || sharing(left, removed).length) {
    return;
  }
  // The chat must not keep answering with a removed model.
  const active = modelStore.remoteModels.some(
    m => m.serverId === server.id && m.id === modelStore.activeModelId,
  );
  if (active) {
    await modelStore.manualReleaseContext();
  }
  serverStore.removeServer(server.id);
}

export const isInChat = (config: CloudProviderConfig): boolean =>
  !!serverFor(config);

/** Copies a connection's key and chosen models into the chat's model list. */
async function copyToChat(id: string) {
  const all = await cloudProviderManager.load();
  const config = all.find(c => c.id === id);
  if (!config) {
    throw new Error('Provider not found.');
  }
  const apiKey = await cloudProviderManager.getApiKey(id);
  if (!apiKey && !isLocalUrl(config.baseUrl)) {
    throw new Error('Add an API key first.');
  }
  // Noted before unticked models disappear from the list.
  const current = modelStore.remoteModels.find(
    m => m.id === modelStore.activeModelId,
  );
  const serverId =
    serverFor(config)?.id ??
    serverStore.addServer({name: config.name, url: chatServerUrlFor(config)});
  if (apiKey) {
    await serverStore.setApiKey(serverId, apiKey);
  }
  const chosen = modelsOf(config);
  chosen.forEach(m => serverStore.addUserSelectedModel(serverId, m));
  const wanted = new Set(sharing(all, config).flatMap(modelsOf));
  serverStore.userSelectedModels
    .filter(m => m.serverId === serverId && !wanted.has(m.remoteModelId))
    .forEach(m =>
      serverStore.removeUserSelectedModel(serverId, m.remoteModelId),
    );
  return {serverId, chosen, current};
}

/** Selects a model of this connection, keeping the current one if ticked. */
async function selectFrom({
  serverId,
  chosen,
  current,
}: Awaited<ReturnType<typeof copyToChat>>): Promise<void> {
  const keep =
    current?.serverId === serverId &&
    chosen.includes(current.remoteModelId ?? '');
  const model = modelStore.remoteModels.find(
    m =>
      m.serverId === serverId &&
      m.remoteModelId === (keep ? current?.remoteModelId : chosen[0]),
  );
  if (!model) {
    throw new Error('Could not add the model to the chat.');
  }
  await modelStore.selectModel(model);
}

/** Puts every chosen model in the chat's model list and selects one. */
export async function connectProviderToChat(id: string): Promise<void> {
  await selectFrom(await copyToChat(id));
}

/** After an edit: updates a connection that chat already uses. */
export async function syncWithChat(id: string): Promise<void> {
  const copied = await copyToChat(id);
  // Reload the model in use so a new key takes effect.
  if (copied.current?.serverId === copied.serverId) {
    await selectFrom(copied);
  }
}

/** Asks before any message leaves the phone, then selects the model. */
export function confirmUseInChat(provider: {id: string; name: string}): void {
  Alert.alert(
    `Chat with ${provider.name}?`,
    'Your messages, and saved memories that match them, will be sent to this company. It may charge you.',
    [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Use in chat',
        onPress: () => {
          connectProviderToChat(provider.id).then(
            () => Alert.alert('Ready', 'Open Chat and send a message.'),
            e => Alert.alert('Could not connect', e.message),
          );
        },
      },
    ],
  );
}
