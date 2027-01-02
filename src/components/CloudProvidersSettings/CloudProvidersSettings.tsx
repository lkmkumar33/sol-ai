import React, {useEffect, useRef, useState} from 'react';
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
  type RoutingSettings,
} from '../../services/cloudProviders';
import {modelsOf} from '../../services/cloudProviders/models';
import {
  confirmUseInChat,
  disconnectFromChat,
  isInChat,
  syncWithChat,
} from '../../services/cloudProviders/useInChat';

const API_FORMATS = [
  {kind: 'openai-compatible', label: 'OpenAI-compatible'},
  {kind: 'anthropic', label: 'Anthropic'},
  {kind: 'gemini', label: 'Gemini'},
] as const;

// Shortcuts that only fill the form. Nothing is added until the user saves.
const PRESETS = [
  ['OpenAI (GPT)', 'openai-compatible', 'https://api.openai.com/v1'],
  ['Claude', 'anthropic', 'https://api.anthropic.com/v1'],
  [
    'Google Gemini',
    'gemini',
    'https://generativelanguage.googleapis.com/v1beta',
  ],
  ['Meta', 'openai-compatible', 'https://api.meta.ai/v1'],
  [
    'Qwen',
    'openai-compatible',
    'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
  ],
  ['OpenRouter', 'openai-compatible', 'https://openrouter.ai/api/v1'],
  ['Ollama (this phone)', 'openai-compatible', 'http://localhost:11434/v1'],
] as const;

export const CloudProvidersSettings: React.FC = () => {
  const [providers, setProviders] = useState<CloudProviderConfig[]>([]);
  const [editing, setEditing] = useState<CloudProviderDraft | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [check, setCheck] = useState('');
  const [checking, setChecking] = useState(false);
  // Ignores a reply that arrives after the details were changed.
  const checkRun = useRef(0);
  const [health, setHealth] = useState<
    Record<string, {status: string; latencyMs?: number; message?: string}>
  >({});
  const [usage, setUsage] = useState<
    Record<
      string,
      {
        requestCount: number;
        inputTokens: number;
        outputTokens: number;
        estimatedRequests: number;
        totalLatencyMs: number;
        errorCount: number;
      }
    >
  >({});
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  const [routing, setRouting] = useState<RoutingSettings>({
    autoRouting: false,
    strategy: 'priority',
  });
  const changeRouting = async (patch: Partial<RoutingSettings>) =>
    setRouting(await cloudProviderManager.setRouting(patch));

  const refresh = async () => {
    setRouting(await cloudProviderManager.getRouting());
    setProviders(await cloudProviderManager.load());
    setHealth(await cloudProviderManager.getHealth());
    setUsage(await cloudProviderManager.getUsage());
  };
  useEffect(() => {
    refresh().catch(console.warn);
  }, []);

  const resetCheck = () => {
    checkRun.current += 1;
    setModels([]);
    setSearch('');
    setCheck('');
    setChecking(false);
  };
  const fetchModels = async () => {
    if (!editing) return;
    resetCheck();
    const run = checkRun.current;
    setChecking(true);
    try {
      const found = await cloudProviderManager.listModels({
        ...editing,
        apiKey,
      });
      if (run !== checkRun.current) return;
      setModels(found);
      setCheck(`✓ Connected. ${found.length} models found. Tap one below.`);
    } catch (e) {
      if (run !== checkRun.current) return;
      setCheck(`✗ Failed: ${e instanceof Error ? e.message : 'Try again.'}`);
    }
    setChecking(false);
  };
  const picked = editing ? modelsOf(editing) : [];
  const pick = (ids: string[]) => {
    if (editing) {
      setEditing({
        ...editing,
        models: ids,
        model: ids.map(m => m.trim()).find(Boolean) ?? '',
      });
    }
  };
  const matches = models.filter(m =>
    m.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const beginEdit = (provider: CloudProviderConfig) => {
    resetCheck();
    setEditing({...provider, apiKey: ''});
    setApiKey('');
  };
  const addCustom = () => {
    resetCheck();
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
  const store = async (draft: CloudProviderDraft, tested: boolean) => {
    setBusy(true);
    try {
      const before = providers.find(p => p.id === draft.id);
      const wasInChat = !!before && isInChat(before);
      const saved = await cloudProviderManager.save(draft);
      // A new connection is last in the list; an edited one keeps its id.
      const added = draft.id
        ? saved.find(p => p.id === draft.id)
        : saved[saved.length - 1];
      // A renamed or moved connection must not leave its old entry in chat.
      const moved =
        !!before &&
        !!added &&
        (before.name !== added.name || before.baseUrl !== added.baseUrl);
      if (before && moved) {
        await disconnectFromChat(before);
      }
      const inChat = wasInChat && !moved && !!added?.enabled;
      if (inChat) {
        await syncWithChat(added!.id);
      }
      setEditing(null);
      setApiKey('');
      await refresh();
      // A working connection is offered to chat straight away.
      if (tested && added?.enabled && !inChat) {
        confirmUseInChat(added);
      } else {
        Alert.alert(
          'Cloud AI',
          'Provider configuration saved. API keys are stored in Android Keystore-backed secure storage.',
        );
      }
    } catch (e) {
      Alert.alert(
        'Could not save provider',
        e instanceof Error ? e.message : 'Please check the configuration.',
      );
    } finally {
      setBusy(false);
    }
  };
  // Saves only after the provider answers, unless the user insists.
  const save = async () => {
    if (!editing) {
      return;
    }
    const draft = {...editing, apiKey};
    const run = checkRun.current;
    setBusy(true);
    try {
      await cloudProviderManager.testDraft(draft);
    } catch (e) {
      setBusy(false);
      Alert.alert(
        'Not working yet',
        e instanceof Error ? e.message : 'The provider did not answer.',
        [
          {text: 'Fix details', style: 'cancel'},
          {text: 'Save anyway', onPress: () => store(draft, false)},
        ],
      );
      return;
    }
    // The details were changed or closed while testing.
    if (run !== checkRun.current) {
      setBusy(false);
      return;
    }
    await store(draft, true);
  };

  return (
    <Card elevation={0} style={styles.card}>
      <Card.Title
        title="Cloud AI Providers"
        subtitle="Connect multiple model APIs. Keys stay in secure device storage."
        subtitleNumberOfLines={2}
      />
      <Card.Content>
        <View style={styles.row}>
          <View style={styles.info}>
            <Text variant="titleSmall">Automatic routing</Text>
            <Text variant="bodySmall">
              If your chosen model hits a rate limit, timeout, network or server
              error, chat and voice can use your backup or another enabled
              connection. That company then receives the conversation.
            </Text>
          </View>
          <Switch
            testID="auto-routing-switch"
            value={routing.autoRouting}
            onValueChange={autoRouting => changeRouting({autoRouting})}
          />
        </View>
        {routing.autoRouting && (
          <View style={styles.actions}>
            {(['priority', 'fastest', 'reliable', 'least-used'] as const).map(
              strategy => (
                <Button
                  key={strategy}
                  compact
                  mode={
                    routing.strategy === strategy ? 'contained' : 'outlined'
                  }
                  onPress={() => changeRouting({strategy})}>
                  {strategy}
                </Button>
              ),
            )}
          </View>
        )}
        {providers.map(provider => (
          <View key={provider.id} style={styles.provider}>
            <View style={styles.row}>
              <View style={styles.info}>
                <Text variant="titleSmall">{provider.name}</Text>
                <Text variant="bodySmall" numberOfLines={3}>
                  {modelsOf(provider).join(', ')}
                </Text>
                <Text variant="labelSmall">
                  {provider.apiKeyConfigured
                    ? 'API key saved'
                    : 'API key not configured'}{' '}
                  · {provider.enabled ? 'Enabled' : 'Disabled'}
                  {routing.backupProviderId === provider.id ? ' · Backup' : ''}
                  {provider.fallbackOrder != null
                    ? ` · Fallback #${provider.fallbackOrder}`
                    : ''}
                </Text>
              </View>
              <Switch
                value={provider.enabled}
                onValueChange={async value => {
                  await cloudProviderManager.setEnabled(provider.id, value);
                  // Off means chat stops sending to this company.
                  if (!value) {
                    await disconnectFromChat(provider);
                  }
                  await refresh();
                }}
              />
            </View>
            <Text variant="labelSmall" style={styles.health}>
              Health: {health[provider.id]?.status ?? 'not tested'}
              {health[provider.id]?.latencyMs != null
                ? ` · ${health[provider.id].latencyMs} ms`
                : ''}
            </Text>
            <View style={styles.actions}>
              <Button
                compact
                onPress={async () => {
                  setBusy(true);
                  try {
                    const result = await cloudProviderManager.testModel(
                      provider.id,
                    );
                    await refresh();
                    Alert.alert(
                      'Model test',
                      `${result.status}${result.latencyMs != null ? ` · ${result.latencyMs} ms` : ''}${result.message ? `\n${result.message}` : ''}`,
                    );
                  } finally {
                    setBusy(false);
                  }
                }}>
                Test model
              </Button>
              <Button compact onPress={() => setDiagnosticsOpen(v => !v)}>
                {diagnosticsOpen ? 'Hide usage' : 'Usage & diagnostics'}
              </Button>
              {routing.autoRouting && (
                <>
                  <Button
                    compact
                    onPress={async () => {
                      if (provider.fallbackOrder != null) {
                        await cloudProviderManager.clearFallback(provider.id);
                        await refresh();
                        return;
                      }
                      const current = Math.max(
                        0,
                        ...providers.map(p => p.fallbackOrder ?? 0),
                      );
                      await cloudProviderManager.setFallbackOrder(
                        provider.id,
                        current + 1,
                      );
                      await refresh();
                    }}>
                    {provider.fallbackOrder != null
                      ? 'Remove fallback'
                      : 'Add to fallback'}
                  </Button>
                  <Button
                    compact
                    disabled={!provider.enabled}
                    onPress={() =>
                      changeRouting({
                        backupProviderId:
                          routing.backupProviderId === provider.id
                            ? undefined
                            : provider.id,
                      })
                    }>
                    {routing.backupProviderId === provider.id
                      ? 'Remove backup'
                      : 'Set backup'}
                  </Button>
                </>
              )}
              <Button
                compact
                onPress={async () => {
                  try {
                    const found = await cloudProviderManager.detectCapabilities(
                      provider.id,
                    );
                    const names = Object.entries(found)
                      .filter(([, on]) => on)
                      .map(([name]) => name);
                    Alert.alert(
                      'Capabilities',
                      names.length
                        ? names.join(', ')
                        : 'This provider did not report any.',
                    );
                  } catch (e) {
                    Alert.alert(
                      'Detection failed',
                      e instanceof Error ? e.message : 'Try again.',
                    );
                  }
                }}>
                Detect capabilities
              </Button>
              <Button compact onPress={() => beginEdit(provider)}>
                Configure
              </Button>
              {provider.apiKeyConfigured && (
                <Button
                  compact
                  mode="contained-tonal"
                  disabled={!provider.enabled}
                  onPress={() => confirmUseInChat(provider)}>
                  Use in chat
                </Button>
              )}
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
                        await disconnectFromChat(provider);
                        await refresh();
                      },
                    },
                  ])
                }>
                Remove
              </Button>
            </View>
            {diagnosticsOpen && (
              <View style={styles.diagnostics}>
                <Text variant="labelMedium">Usage for {provider.model}</Text>
                <Text variant="bodySmall">
                  Requests: {usage[provider.id]?.requestCount ?? 0} · Errors:{' '}
                  {usage[provider.id]?.errorCount ?? 0}
                </Text>
                <Text variant="bodySmall">
                  Input tokens: {usage[provider.id]?.inputTokens ?? 0} · Output
                  tokens: {usage[provider.id]?.outputTokens ?? 0}
                </Text>
                <Text variant="bodySmall">
                  Average latency:{' '}
                  {usage[provider.id]?.requestCount
                    ? Math.round(
                        (usage[provider.id]?.totalLatencyMs ?? 0) /
                          usage[provider.id].requestCount,
                      )
                    : 0}{' '}
                  ms
                </Text>
                {(usage[provider.id]?.estimatedRequests ?? 0) > 0 && (
                  <Text variant="bodySmall">
                    Token counts unavailable on{' '}
                    {usage[provider.id].estimatedRequests} request(s); token
                    totals are partial, not estimates.
                  </Text>
                )}
                {health[provider.id]?.message ? (
                  <Text variant="bodySmall">
                    Last diagnostic: {health[provider.id].message}
                  </Text>
                ) : null}
              </View>
            )}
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
            {!editing.id && (
              <View style={styles.actions}>
                {PRESETS.map(([name, kind, baseUrl]) => (
                  <Button
                    key={name}
                    compact
                    mode="outlined"
                    onPress={() => {
                      resetCheck();
                      // A key typed for another company must not follow.
                      setApiKey('');
                      setEditing({
                        ...editing,
                        name,
                        kind,
                        baseUrl,
                        model: '',
                        models: [],
                      });
                    }}>
                    {name}
                  </Button>
                ))}
              </View>
            )}
            <TextInput
              label="Provider name"
              value={editing.name}
              onChangeText={name => setEditing({...editing, name})}
              mode="outlined"
            />
            <Text variant="labelLarge">API format</Text>
            <View style={styles.actions}>
              {API_FORMATS.map(format => {
                const selected =
                  format.kind === editing.kind ||
                  (format.kind === 'openai-compatible' &&
                    editing.kind === 'openai');
                return (
                  <Button
                    key={format.kind}
                    testID={`api-format-${format.kind}`}
                    compact
                    mode={selected ? 'contained' : 'outlined'}
                    accessibilityState={{selected}}
                    onPress={() => {
                      resetCheck();
                      setEditing({...editing, kind: format.kind});
                    }}>
                    {format.label}
                  </Button>
                );
              })}
            </View>
            <TextInput
              label="Base URL"
              value={editing.baseUrl}
              onChangeText={baseUrl => {
                resetCheck();
                setEditing({...editing, baseUrl});
              }}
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
              onChangeText={v => {
                resetCheck();
                setApiKey(v);
              }}
              testID="api-key-input"
              secureTextEntry
              autoCapitalize="none"
              mode="outlined"
            />
            <Button
              testID="fetch-models"
              mode="contained-tonal"
              loading={checking}
              disabled={checking}
              onPress={fetchModels}>
              Check & fetch models
            </Button>
            {!!check && <Text variant="bodyMedium">{check}</Text>}
            {models.length > 0 && (
              <View>
                <TextInput
                  label="Search models"
                  value={search}
                  onChangeText={setSearch}
                  autoCapitalize="none"
                  mode="outlined"
                />
                {matches.slice(0, 30).map(id => (
                  <Button
                    key={id}
                    compact
                    mode={picked.includes(id) ? 'contained' : 'text'}
                    accessibilityState={{selected: picked.includes(id)}}
                    onPress={() =>
                      pick(
                        picked.includes(id)
                          ? picked.filter(m => m !== id)
                          : [...picked, id],
                      )
                    }>
                    {id}
                  </Button>
                ))}
                <Button
                  compact
                  mode="outlined"
                  onPress={() =>
                    pick([...new Set([...picked, ...matches.slice(0, 30)])])
                  }>
                  Select all shown
                </Button>
                <Text variant="bodySmall">{picked.length} selected</Text>
                {matches.length > 30 && (
                  <Text variant="bodySmall">
                    Showing 30 of {matches.length}. Search to narrow the list.
                  </Text>
                )}
              </View>
            )}
            <TextInput
              label="Model IDs (pick above, or type with commas)"
              value={(editing.models ?? [editing.model]).join(',')}
              onChangeText={v => pick(v.split(','))}
              multiline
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
                Test & save
              </Button>
              <Button
                onPress={() => {
                  resetCheck();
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
  health: {marginTop: 3, opacity: 0.8},
  diagnostics: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(120,140,170,0.10)',
    gap: 3,
  },
});
