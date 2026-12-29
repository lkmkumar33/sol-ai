import React, {useEffect, useState} from 'react';
import {Alert, View, StyleSheet} from 'react-native';
import {
  Button,
  Card,
  Divider,
  Switch,
  Text,
  TextInput,
} from 'react-native-paper';
import {
  cloudProviderManager,
  type CloudProviderConfig,
  type CloudProviderDraft,
} from '../../services/cloudProviders';
import {
  chatServerUrl,
  connectProviderToChat as startChatWith,
} from '../../services/cloudProviders/useInChat';

export const CloudProvidersSettings: React.FC = () => {
  const [providers, setProviders] = useState<CloudProviderConfig[]>([]);
  const [editing, setEditing] = useState<CloudProviderDraft | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => setProviders(await cloudProviderManager.load());
  useEffect(() => {
    refresh().catch(console.warn);
  }, []);

  const confirmChat = (provider: CloudProviderConfig) =>
    Alert.alert(
      `Chat with ${provider.name}?`,
      'Your messages, and saved memories that match them, will be sent to this company. It may charge you.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Use in chat',
          onPress: () => {
            startChatWith(provider.id).then(
              () => Alert.alert('Ready', 'Open Chat and send a message.'),
              e => Alert.alert('Could not connect', e.message),
            );
          },
        },
      ],
    );

  const beginEdit = (provider: CloudProviderConfig) => {
    setEditing({...provider, apiKey: ''});
    setApiKey('');
  };
  const addCustom = () => {
    setEditing({
      name: '',
      kind: 'openai-compatible',
      baseUrl: 'https://',
      model: '',
      enabled: true,
      isPrimary: false,
    });
    setApiKey('');
  };
  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await cloudProviderManager.save({...editing, apiKey});
      setEditing(null);
      setApiKey('');
      await refresh();
      Alert.alert(
        'Cloud AI',
        'Provider configuration saved. API keys are stored in Android Keystore-backed secure storage.',
      );
    } catch (e) {
      Alert.alert(
        'Could not save provider',
        e instanceof Error ? e.message : 'Please check the configuration.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card elevation={0} style={styles.card}>
      <Card.Title
        title="Cloud AI Providers"
        subtitle="Connect multiple model APIs. Keys stay in secure device storage."
      />
      <Card.Content>
        {providers.map(provider => (
          <View key={provider.id} style={styles.provider}>
            <View style={styles.row}>
              <View style={styles.info}>
                <Text variant="titleSmall">{provider.name}</Text>
                <Text variant="bodySmall" numberOfLines={1}>
                  {provider.model}
                </Text>
                <Text variant="labelSmall">
                  {provider.apiKeyConfigured
                    ? 'API key saved'
                    : 'API key not configured'}{' '}
                  · {provider.enabled ? 'Enabled' : 'Disabled'}
                  {provider.isPrimary ? ' · Primary' : ''}
                </Text>
              </View>
              <Switch
                value={provider.enabled}
                onValueChange={async value => {
                  await cloudProviderManager.setEnabled(provider.id, value);
                  await refresh();
                }}
              />
            </View>
            <View style={styles.actions}>
              <Button
                compact
                mode={provider.isPrimary ? 'contained' : 'outlined'}
                onPress={async () => {
                  await cloudProviderManager.setPrimary(provider.id);
                  await refresh();
                }}>
                Set primary
              </Button>
              <Button compact onPress={() => beginEdit(provider)}>
                Configure
              </Button>
              {provider.apiKeyConfigured && chatServerUrl(provider) && (
                <Button
                  compact
                  mode="contained-tonal"
                  onPress={() => confirmChat(provider)}>
                  Use in chat
                </Button>
              )}
              {provider.id.startsWith('custom-') && (
                <Button
                  compact
                  textColor="#d44"
                  onPress={() =>
                    Alert.alert('Remove provider?', provider.name, [
                      {text: 'Cancel'},
                      {
                        text: 'Remove',
                        style: 'destructive',
                        onPress: async () => {
                          await cloudProviderManager.remove(provider.id);
                          await refresh();
                        },
                      },
                    ])
                  }>
                  Remove
                </Button>
              )}
            </View>
          </View>
        ))}
        <Button mode="outlined" icon="plus" onPress={addCustom}>
          Add custom API endpoint
        </Button>
        {editing && (
          <View style={styles.editor}>
            <Divider />
            <Text variant="titleMedium">
              {editing.id ? `Configure ${editing.name}` : 'Custom endpoint'}
            </Text>
            <TextInput
              label="Provider name"
              value={editing.name}
              onChangeText={name => setEditing({...editing, name})}
              mode="outlined"
            />
            <TextInput
              label="API format (openai-compatible, anthropic, gemini)"
              value={editing.kind}
              onChangeText={v =>
                setEditing({...editing, kind: v as CloudProviderDraft['kind']})
              }
              mode="outlined"
            />
            <TextInput
              label="Base URL"
              value={editing.baseUrl}
              onChangeText={baseUrl => setEditing({...editing, baseUrl})}
              autoCapitalize="none"
              mode="outlined"
            />
            <TextInput
              label="Model ID"
              value={editing.model}
              onChangeText={model => setEditing({...editing, model})}
              autoCapitalize="none"
              mode="outlined"
            />
            <TextInput
              label={
                editing.apiKeyConfigured
                  ? 'New API key (leave blank to keep current)'
                  : 'API key'
              }
              value={apiKey}
              onChangeText={setApiKey}
              secureTextEntry
              autoCapitalize="none"
              mode="outlined"
            />
            <Text variant="bodySmall">
              Use OpenAI-compatible for Grok, NVIDIA NIM, OpenRouter, and
              compatible custom gateways. For providers with a non-standard API,
              choose its matching format.
            </Text>
            <View style={styles.actions}>
              <Button
                mode="contained"
                loading={busy}
                disabled={busy}
                onPress={save}>
                Save provider
              </Button>
              <Button
                onPress={() => {
                  setEditing(null);
                  setApiKey('');
                }}>
                Cancel
              </Button>
            </View>
          </View>
        )}
      </Card.Content>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {marginVertical: 8},
  provider: {paddingVertical: 10},
  row: {flexDirection: 'row', alignItems: 'center'},
  info: {flex: 1, paddingRight: 8},
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 6,
    gap: 6,
  },
  editor: {gap: 10, marginTop: 16},
});
