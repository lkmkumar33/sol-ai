import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import {apiBase} from '../../api/http';
import {chatServerUrlFor} from './chatUrl';
import {modelsOf} from './models';
import {
  buildRoute,
  classifyCloudError,
  CloudRequestError,
  COOLDOWN_MS,
  FAILURES_BEFORE_COOLDOWN,
  isAvailable,
  isRecoverableCloudError,
  redactSecrets,
} from './routingPolicy';
import type {
  CloudChatRequest,
  CloudChatResponse,
  CloudProviderConfig,
  CloudProviderDraft,
  CloudProviderHealth,
  CloudUsageStats,
  CloudModelCapabilities,
  RoutingSettings,
} from './types';

const CONFIG_KEY = 'sol.cloudProviders.v1';
const KEYCHAIN_SERVICE = 'ai.sol.cloud-provider';
const CONVERSATION_PROVIDER_KEY = 'sol.cloudProviders.conversationSelection.v1';
const HEALTH_KEY = 'sol.cloudProviders.health.v1';
const USAGE_KEY = 'sol.cloudProviders.usage.v1';
const ROUTING_KEY = 'sol.cloudProviders.routing.v1';
const DEFAULT_ROUTING: RoutingSettings = {
  autoRouting: false,
  strategy: 'priority',
};
const DEFAULT_TIMEOUT_MS = 45000;
const MAX_TIMEOUT_MS = 180000;

// Cloud connections are user-configured. Never seed a provider catalogue.
const DEFAULTS: CloudProviderConfig[] = [];
const LEGACY_BUILTIN_IDS = new Set([
  'openai',
  'anthropic',
  'gemini',
  'grok',
  'nvidia',
  'openrouter',
]);

// People often paste the full request URL; the path is added when sending.
const normaliseBaseUrl = (value: string) =>
  value
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(chat\/completions|messages)$/i, '');
export const isLocalUrl = (value: string) =>
  /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|\[::1\])(:\d+)?(\/|$)/i.test(
    value,
  );
const safeJson = async (response: Response) => {
  const body = await response.text();
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw new Error('Provider returned invalid JSON.');
  }
};

class CloudProviderManager {
  private configs: CloudProviderConfig[] = DEFAULTS;
  private loaded = false;
  private health: Record<string, CloudProviderHealth> = {};
  private usage: Record<string, CloudUsageStats> = {};
  private telemetryLoaded = false;

  private async loadTelemetry() {
    if (this.telemetryLoaded) return;
    try {
      const [health, usage] = await Promise.all([
        AsyncStorage.getItem(HEALTH_KEY),
        AsyncStorage.getItem(USAGE_KEY),
      ]);
      this.health = health ? JSON.parse(health) : {};
      this.usage = usage ? JSON.parse(usage) : {};
    } catch {
      this.health = {};
      this.usage = {};
    }
    this.telemetryLoaded = true;
  }

  private async recordResult(
    id: string,
    latencyMs: number,
    ok: boolean,
    usage?: {inputTokens?: number; outputTokens?: number},
    error?: unknown,
  ) {
    await this.loadTelemetry();
    const current = this.usage[id] ?? {
      requestCount: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedRequests: 0,
      totalLatencyMs: 0,
      errorCount: 0,
    };
    current.requestCount += 1;
    current.totalLatencyMs += latencyMs;
    if (ok) {
      current.inputTokens += usage?.inputTokens ?? 0;
      current.outputTokens += usage?.outputTokens ?? 0;
      if (usage?.inputTokens == null || usage?.outputTokens == null) {
        current.estimatedRequests += 1;
      }
      current.successCount = (current.successCount ?? 0) + 1;
      current.successLatencyMs = (current.successLatencyMs ?? 0) + latencyMs;
      current.lastSuccessAt = Date.now();
    } else {
      current.errorCount += 1;
    }
    this.usage[id] = current;

    if (ok) {
      this.health[id] = {status: 'healthy', latencyMs, checkedAt: Date.now()};
    } else {
      const kind = classifyCloudError(error);
      const recoverable = isRecoverableCloudError(error);
      const failures = recoverable
        ? (this.health[id]?.consecutiveFailures ?? 0) + 1
        : 0;
      const wait =
        (error as CloudRequestError)?.retryAfterMs ??
        (failures >= FAILURES_BEFORE_COOLDOWN ? COOLDOWN_MS : 0);
      this.health[id] = {
        status:
          kind === 'auth'
            ? 'unauthorized'
            : kind === 'rate_limit'
              ? 'rate_limited'
              : kind === 'timeout'
                ? 'timeout'
                : kind === 'server' || kind === 'network'
                  ? 'unavailable'
                  : 'error',
        latencyMs,
        checkedAt: Date.now(),
        consecutiveFailures: failures,
        cooldownUntil: wait ? Date.now() + wait : undefined,
        message: redactSecrets(
          error instanceof Error ? error.message : String(error),
        ).slice(0, 240),
      };
    }
    await Promise.all([
      AsyncStorage.setItem(USAGE_KEY, JSON.stringify(this.usage)),
      AsyncStorage.setItem(HEALTH_KEY, JSON.stringify(this.health)),
    ]);
  }

  async getRouting(): Promise<RoutingSettings> {
    try {
      const raw = await AsyncStorage.getItem(ROUTING_KEY);
      return {...DEFAULT_ROUTING, ...(raw ? JSON.parse(raw) : {})};
    } catch {
      return {...DEFAULT_ROUTING};
    }
  }

  async setRouting(patch: Partial<RoutingSettings>): Promise<RoutingSettings> {
    const next = {...(await this.getRouting()), ...patch};
    await AsyncStorage.setItem(ROUTING_KEY, JSON.stringify(next));
    return next;
  }

  async clearFallback(id: string): Promise<void> {
    await this.load();
    this.configs = this.configs.map(c =>
      c.id === id ? {...c, fallbackOrder: undefined} : c,
    );
    await this.persist();
  }

  /**
   * Reads capabilities from the provider's model list. Only fields the
   * provider actually reports are stored; nothing is guessed from the name.
   */
  async detectCapabilities(
    id: string,
  ): Promise<Partial<CloudModelCapabilities>> {
    await this.load();
    const config = this.configs.find(c => c.id === id);
    if (!config) {
      throw new Error('Provider not found.');
    }
    if (config.kind !== 'openai' && config.kind !== 'openai-compatible') {
      return {};
    }
    const key = await this.getApiKey(id);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let data: any;
    try {
      const response = await fetch(
        `${apiBase(chatServerUrlFor(config))}/models`,
        {
          headers: {
            ...config.headers,
            ...(key ? {Authorization: `Bearer ${key}`} : {}),
          },
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        throw new CloudRequestError(
          `${config.name} HTTP ${response.status}`,
          response.status,
        );
      }
      data = await safeJson(response);
    } finally {
      clearTimeout(timer);
    }
    const entry = data?.data?.find((m: any) => m.id === config.model);
    const inputs: string[] | undefined = entry?.architecture?.input_modalities;
    const params: string[] | undefined = entry?.supported_parameters;
    const found: Partial<CloudModelCapabilities> = {
      ...(inputs && {
        text: inputs.includes('text'),
        image: inputs.includes('image'),
        audioInput: inputs.includes('audio'),
      }),
      ...(params && {
        tools: params.includes('tools'),
        structuredOutput: params.includes('structured_outputs'),
      }),
    };
    if (Object.keys(found).length) {
      this.configs = this.configs.map(c =>
        c.id === id ? {...c, capabilities: found} : c,
      );
      await this.persist();
    }
    return found;
  }

  async getHealth(): Promise<Record<string, CloudProviderHealth>> {
    await this.loadTelemetry();
    return {...this.health};
  }
  async getUsage(): Promise<Record<string, CloudUsageStats>> {
    await this.loadTelemetry();
    return {...this.usage};
  }
  async clearUsage(): Promise<void> {
    this.usage = {};
    await AsyncStorage.removeItem(USAGE_KEY);
  }

  /** Configuration export intentionally excludes API keys and custom secret headers. */
  async exportRedactedConfig(): Promise<string> {
    const configs = await this.load();
    return JSON.stringify(
      configs.map(({headers, extraBody: _extraBody, ...item}) => ({
        ...item,
        apiKeyConfigured: !!item.apiKeyConfigured,
        headers: headers
          ? Object.keys(headers).reduce<Record<string, string>>((out, key) => {
              out[key] = '[REDACTED]';
              return out;
            }, {})
          : undefined,
      })),
      null,
      2,
    );
  }

  /** Sends a minimal, explicit test prompt to the selected model. This may incur provider charges. */
  async testModel(providerId: string): Promise<CloudProviderHealth> {
    const started = Date.now();
    try {
      await this.chat({
        providerId,
        messages: [{role: 'user', content: 'Reply with OK.'}],
        timeoutMs: 20000,
        allowFallback: false,
      });
      const health = {
        status: 'healthy' as const,
        latencyMs: Date.now() - started,
        checkedAt: Date.now(),
        message: 'Model returned a response.',
      };
      return health;
    } catch (error) {
      const health = {
        status: /401|unauthorized/i.test(String(error))
          ? ('unauthorized' as const)
          : /429|rate.?limit/i.test(String(error))
            ? ('rate_limited' as const)
            : /timeout|abort/i.test(String(error))
              ? ('timeout' as const)
              : ('error' as const),
        latencyMs: Date.now() - started,
        checkedAt: Date.now(),
        message: error instanceof Error ? error.message : 'Model test failed.',
      };
      return health;
    }
  }

  /**
   * Checks the details typed in the form, before saving, by reading the
   * provider's model list. Returns the model IDs it reports.
   */
  async listModels(draft: CloudProviderDraft): Promise<string[]> {
    await this.load();
    const baseUrl = normaliseBaseUrl(draft.baseUrl);
    if (!/^https:\/\/[^\s/]+/i.test(baseUrl) && !isLocalUrl(baseUrl)) {
      throw new Error(
        'Enter a Base URL starting with https:// (http:// only for a server on this phone).',
      );
    }
    let key = draft.apiKey?.trim();
    const saved = this.configs.find(c => c.id === draft.id);
    // A saved key is only ever sent to the address it was saved for.
    if (!key && saved && saved.baseUrl === baseUrl) {
      key = await this.getApiKey(saved.id);
    }
    const headers: Record<string, string> = {...draft.headers};
    let url =
      draft.kind === 'gemini' || draft.kind === 'anthropic'
        ? `${baseUrl}/models`
        : `${apiBase(chatServerUrlFor({kind: draft.kind, baseUrl}))}/models`;
    if (draft.kind === 'anthropic') {
      headers['anthropic-version'] = '2023-06-01';
      if (key) {
        headers['x-api-key'] = key;
      }
      url += '?limit=1000';
    } else if (draft.kind === 'gemini') {
      if (key) {
        headers['x-goog-api-key'] = key;
      }
      url += '?pageSize=1000';
    } else if (key) {
      headers.Authorization = `Bearer ${key}`;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(url, {headers, signal: controller.signal});
      if (!response.ok) {
        const hint =
          response.status === 401 || response.status === 403
            ? 'Check the API key.'
            : response.status === 404
              ? 'Check the Base URL and API format.'
              : 'Try again later.';
        throw new Error(`HTTP ${response.status}. ${hint}`);
      }
      const data: any = await safeJson(response);
      const entries: any[] =
        draft.kind === 'gemini'
          ? (data.models ?? []).filter(
              (m: any) =>
                !m.supportedGenerationMethods ||
                m.supportedGenerationMethods.includes('generateContent'),
            )
          : (data.data ?? []);
      const ids = entries
        .map(m => String(m.id ?? m.name ?? '').replace(/^models\//, ''))
        .filter(Boolean);
      if (!ids.length) {
        throw new Error('Connected, but no models were listed.');
      }
      return [...new Set(ids)].sort();
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error('No reply after 20 seconds.');
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Sends one tiny real request with the typed details, the same way chat
   * will, without saving anything. Throws with the reason if it fails.
   */
  async testDraft(draft: CloudProviderDraft): Promise<void> {
    await this.load();
    const baseUrl = normaliseBaseUrl(draft.baseUrl);
    const model = modelsOf(draft)[0] ?? '';
    if (!draft.name.trim() || !baseUrl || !model) {
      throw new Error('Name, Base URL and Model ID are required.');
    }
    if (!/^https:\/\/[^\s/]+/i.test(baseUrl) && !isLocalUrl(baseUrl)) {
      throw new Error(
        'Use HTTPS for remote providers. HTTP is allowed only for loopback or Android emulator host endpoints.',
      );
    }
    let key = draft.apiKey?.trim();
    const saved = this.configs.find(c => c.id === draft.id);
    if (!key && saved && saved.baseUrl === baseUrl) {
      key = await this.getApiKey(saved.id);
    }
    if (!key && !isLocalUrl(baseUrl)) {
      throw new Error('Enter the API key.');
    }
    const gemini = draft.kind === 'gemini';
    const url = gemini
      ? `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`
      : `${apiBase(chatServerUrlFor({kind: draft.kind, baseUrl}))}/chat/completions`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (key) {
      if (gemini) {
        headers['x-goog-api-key'] = key;
      } else {
        headers.Authorization = `Bearer ${key}`;
      }
    }
    const ask = 'Reply with OK.';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(
          gemini
            ? {contents: [{role: 'user', parts: [{text: ask}]}]}
            : {model, messages: [{role: 'user', content: ask}]},
        ),
        signal: controller.signal,
      });
      const data: any = await safeJson(response).catch(() => null);
      if (!response.ok) {
        const reason = data?.error?.message ?? data?.message ?? '';
        throw new Error(
          redactSecrets(`HTTP ${response.status}. ${reason}`, key)
            .slice(0, 240)
            .trim(),
        );
      }
      if (!(gemini ? data?.candidates : data?.choices)?.length) {
        throw new Error(
          'The address answered, but not with a chat reply. Check the Base URL.',
        );
      }
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error('No reply after 30 seconds.');
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async load(): Promise<CloudProviderConfig[]> {
    if (!this.loaded) {
      try {
        const raw = await AsyncStorage.getItem(CONFIG_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as CloudProviderConfig[];
          // Remove only legacy built-in presets. Preserve connections created
          // by users, including custom connections saved by earlier versions.
          this.configs = saved.filter(
            item =>
              !LEGACY_BUILTIN_IDS.has(item.id) ||
              item.enabled ||
              item.apiKeyConfigured === true,
          );
          if (this.configs.length !== saved.length) {
            await AsyncStorage.setItem(
              CONFIG_KEY,
              JSON.stringify(this.configs),
            );
          }
        }
      } catch (e) {
        console.warn('[CloudProviders] Could not load config', e);
      }
      this.loaded = true;
    }
    return this.configs.map(c => ({...c}));
  }

  private async persist() {
    await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(this.configs));
  }

  async save(draft: CloudProviderDraft): Promise<CloudProviderConfig[]> {
    await this.load();
    const id = draft.id || `custom-${Date.now()}`;
    const existing = this.configs.find(c => c.id === id);
    // Two connections with one name would share a chat entry and a key.
    const taken = new Set(
      this.configs.filter(c => c.id !== id).map(c => c.name.toLowerCase()),
    );
    let name = draft.name.trim();
    for (let n = 2; name && taken.has(name.toLowerCase()); n += 1) {
      name = `${draft.name.trim()} ${n}`;
    }
    const config: CloudProviderConfig = {
      id,
      name,
      kind: draft.kind,
      baseUrl: normaliseBaseUrl(draft.baseUrl),
      model: modelsOf(draft)[0] ?? '',
      models: modelsOf(draft),
      enabled: !!draft.enabled,
      isPrimary: !!draft.isPrimary,
      maxTokens: draft.maxTokens,
      temperature: draft.temperature,
      headers: draft.headers,
      extraBody: draft.extraBody,
      apiKeyConfigured: existing?.apiKeyConfigured,
      fallbackOrder: existing?.fallbackOrder,
      capabilities:
        existing?.model === modelsOf(draft)[0]
          ? existing?.capabilities
          : undefined,
    };
    if (!config.name || !config.baseUrl || !config.model)
      throw new Error('Name, Base URL and Model ID are required.');
    if (
      !/^https:\/\/[^\s/]+/i.test(config.baseUrl) &&
      !isLocalUrl(config.baseUrl)
    ) {
      throw new Error(
        'Use HTTPS for remote providers. HTTP is allowed only for loopback or Android emulator host endpoints.',
      );
    }
    if (
      !draft.apiKey?.trim() &&
      existing?.apiKeyConfigured &&
      existing.baseUrl !== config.baseUrl
    ) {
      await Keychain.resetGenericPassword({
        service: `${KEYCHAIN_SERVICE}.${id}`,
      });
      config.apiKeyConfigured = false;
    }
    if (draft.apiKey?.trim()) {
      await Keychain.setGenericPassword(id, draft.apiKey.trim(), {
        service: `${KEYCHAIN_SERVICE}.${id}`,
        accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
      config.apiKeyConfigured = true;
    }
    if (config.isPrimary)
      this.configs = this.configs.map(c => ({...c, isPrimary: false}));
    const index = this.configs.findIndex(c => c.id === id);
    if (index >= 0) this.configs[index] = config;
    else this.configs.push(config);
    if (!this.configs.some(c => c.isPrimary && c.enabled)) {
      const first = this.configs.find(c => c.enabled);
      if (first)
        this.configs = this.configs.map(c => ({
          ...c,
          isPrimary: c.id === first.id,
        }));
    }
    await this.loadTelemetry();
    delete this.health[id];
    await AsyncStorage.setItem(HEALTH_KEY, JSON.stringify(this.health));
    await this.persist();
    return this.load();
  }

  async getApiKey(id: string): Promise<string | undefined> {
    const credentials = await Keychain.getGenericPassword({
      service: `${KEYCHAIN_SERVICE}.${id}`,
    });
    return credentials ? credentials.password : undefined;
  }

  async remove(id: string) {
    await Keychain.resetGenericPassword({service: `${KEYCHAIN_SERVICE}.${id}`});
    this.configs = this.configs.filter(c => c.id !== id);
    if (!this.configs.some(c => c.isPrimary && c.enabled)) {
      const first = this.configs.find(c => c.enabled);
      if (first)
        this.configs = this.configs.map(c => ({
          ...c,
          isPrimary: c.id === first.id,
        }));
    }
    await this.persist();
  }

  async setEnabled(id: string, enabled: boolean) {
    this.configs = this.configs.map(c => ({
      ...c,
      enabled: c.id === id ? enabled : c.enabled,
      isPrimary: !enabled && c.id === id ? false : c.isPrimary,
    }));
    if (!this.configs.some(c => c.isPrimary && c.enabled)) {
      const first = this.configs.find(c => c.enabled);
      if (first)
        this.configs = this.configs.map(c => ({
          ...c,
          isPrimary: c.id === first.id,
        }));
    }
    await this.persist();
  }

  async setPrimary(id: string) {
    this.configs = this.configs.map(c => ({
      ...c,
      isPrimary: c.id === id,
      fallbackOrder: c.id === id ? undefined : c.fallbackOrder,
      enabled: c.id === id ? true : c.enabled,
    }));
    await this.persist();
  }

  async setFallbackOrder(id: string, order: number): Promise<void> {
    await this.load();
    if (!Number.isInteger(order) || order < 1)
      throw new Error('Fallback position must be a positive whole number.');
    const target = this.configs.find(c => c.id === id);
    if (!target || !target.enabled)
      throw new Error(
        'Enable this connection before adding it to the fallback chain.',
      );
    this.configs = this.configs.map(c =>
      c.id === id ? {...c, fallbackOrder: order} : c,
    );
    await this.persist();
  }

  async getPrimary(): Promise<CloudProviderConfig | undefined> {
    await this.load();
    return (
      this.configs.find(c => c.enabled && c.isPrimary) ??
      this.configs.find(c => c.enabled)
    );
  }

  async setConversationProvider(
    conversationId: string,
    providerId: string,
  ): Promise<void> {
    if (!conversationId || !providerId)
      throw new Error('Conversation and provider are required.');
    await this.load();
    const provider = this.configs.find(
      item => item.id === providerId && item.enabled,
    );
    if (!provider) throw new Error('Selected provider is not enabled.');
    const raw = await AsyncStorage.getItem(CONVERSATION_PROVIDER_KEY);
    const selections = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    selections[conversationId] = providerId;
    await AsyncStorage.setItem(
      CONVERSATION_PROVIDER_KEY,
      JSON.stringify(selections),
    );
  }

  async getConversationProvider(
    conversationId: string,
  ): Promise<string | undefined> {
    const raw = await AsyncStorage.getItem(CONVERSATION_PROVIDER_KEY);
    if (!raw) return undefined;
    try {
      return (JSON.parse(raw) as Record<string, string>)[conversationId];
    } catch {
      return undefined;
    }
  }

  /**
   * Which connections a chat reply may use, the chosen one first. Only the
   * chosen one unless the user turned automatic routing on.
   */
  async planChat(
    selectedId: string,
    requires: (keyof CloudModelCapabilities)[] = [],
  ): Promise<CloudProviderConfig[]> {
    await this.load();
    await this.loadTelemetry();
    const chosen = this.configs.find(c => c.id === selectedId);
    if (!chosen) return [];
    const routing = await this.getRouting();
    if (!routing.autoRouting || !chosen.enabled) return [{...chosen}];
    const fallbacks = buildRoute(
      this.configs,
      this.usage,
      routing.strategy,
      routing.backupProviderId,
    ).filter(
      c =>
        c.id !== chosen.id &&
        // A connection with no key would only fail and end the chain.
        (c.apiKeyConfigured || isLocalUrl(c.baseUrl)) &&
        isAvailable(this.health[c.id]) &&
        !requires.some(cap => c.capabilities?.[cap] === false),
    );
    return [chosen, ...fallbacks].map(c => ({...c}));
  }

  /** Lets real chat replies count towards health and usage. */
  async recordChatResult(
    id: string,
    latencyMs: number,
    ok: boolean,
    usage?: {inputTokens?: number; outputTokens?: number},
    error?: unknown,
  ): Promise<void> {
    try {
      await this.recordResult(id, latencyMs, ok, usage, error);
    } catch {
      // A full disk must not lose the reply itself.
    }
  }

  async chat(request: CloudChatRequest): Promise<CloudChatResponse> {
    await this.load();
    await this.loadTelemetry();
    const routing = await this.getRouting();
    // Off by default: a request only leaves the chosen connection when the
    // user turned routing on, or the caller asked for fallback.
    const allowFallback = request.allowFallback ?? routing.autoRouting;
    const selectedId =
      request.providerId ??
      (request.conversationId
        ? await this.getConversationProvider(request.conversationId)
        : undefined);
    const route = buildRoute(
      this.configs,
      this.usage,
      routing.autoRouting ? routing.strategy : 'priority',
      routing.backupProviderId,
    );
    const chosen = selectedId
      ? this.configs.find(c => c.id === selectedId && c.enabled)
      : routing.autoRouting
        ? (route.find(c => isAvailable(this.health[c.id])) ?? route[0])
        : this.configs.find(c => c.enabled && c.isPrimary);
    if (!chosen) {
      throw new Error(
        selectedId
          ? 'The provider selected for this conversation is not enabled.'
          : 'No cloud provider is selected. Enable one in Settings → Cloud AI Providers.',
      );
    }
    const fallbacks = request.fallbackProviderIds
      ? request.fallbackProviderIds
          .map(id => this.configs.find(c => c.id === id && c.enabled))
          .filter((c): c is CloudProviderConfig => !!c)
      : route;
    const candidates = [chosen];
    if (allowFallback) {
      candidates.push(
        ...fallbacks.filter(
          c =>
            c.id !== chosen.id &&
            isAvailable(this.health[c.id]) &&
            !request.requires?.some(cap => c.capabilities?.[cap] === false),
        ),
      );
    }
    // Without routing, the connection the user would have expected.
    const expected =
      selectedId ?? this.configs.find(c => c.enabled && c.isPrimary)?.id;
    const retries = Math.max(0, Math.min(request.maxRetries ?? 0, 3));
    let lastError: unknown;
    for (const config of candidates) {
      for (let attempt = 0; attempt <= retries; attempt += 1) {
        try {
          const result = await this.requestProvider(config, request);
          return expected && expected !== config.id
            ? {...result, switchedFrom: expected}
            : result;
        } catch (error) {
          lastError = error;
          if (request.signal?.aborted || !isRecoverableCloudError(error)) {
            throw error;
          }
        }
      }
      if (!allowFallback) {
        throw lastError;
      }
    }
    throw new Error(
      `Configured cloud providers failed. ${lastError instanceof Error ? lastError.message : 'Check your API key and network connection.'}`,
    );
  }

  private async requestProvider(
    config: CloudProviderConfig,
    request: CloudChatRequest,
  ): Promise<CloudChatResponse> {
    const credentials = await Keychain.getGenericPassword({
      service: `${KEYCHAIN_SERVICE}.${config.id}`,
    });
    // Ollama, llama.cpp and similar usually run without a key.
    if (!credentials && !isLocalUrl(config.baseUrl)) {
      throw new CloudRequestError(`${config.name}: API key is missing.`);
    }
    const key = credentials ? credentials.password : '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...config.headers,
    };
    let url = '';
    let body: any;
    if (config.kind === 'anthropic') {
      url = `${config.baseUrl}/messages`;
      const system = request.messages
        .filter(m => m.role === 'system')
        .map(m => m.content)
        .join('\n\n');
      body = {
        model: config.model,
        max_tokens: request.maxTokens ?? config.maxTokens ?? 2048,
        temperature: request.temperature ?? config.temperature ?? 0.7,
        system: system || undefined,
        messages: request.messages
          .filter(m => m.role !== 'system')
          .map(m => ({role: m.role, content: m.content})),
      };
      if (key) {
        headers['x-api-key'] = key;
      }
      headers['anthropic-version'] = '2023-06-01';
    } else if (config.kind === 'gemini') {
      url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;
      if (key) {
        headers['x-goog-api-key'] = key;
      }
      const system = request.messages
        .filter(m => m.role === 'system')
        .map(m => m.content)
        .join('\n\n');
      body = {
        systemInstruction: system ? {parts: [{text: system}]} : undefined,
        contents: request.messages
          .filter(m => m.role !== 'system')
          .map(m => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{text: m.content}],
          })),
        generationConfig: {
          temperature: request.temperature ?? config.temperature ?? 0.7,
          maxOutputTokens: request.maxTokens ?? config.maxTokens ?? 2048,
        },
      };
    } else {
      url = `${apiBase(chatServerUrlFor(config))}/chat/completions`;
      body = {
        model: config.model,
        messages: request.messages,
        temperature: request.temperature ?? config.temperature ?? 0.7,
        max_tokens: request.maxTokens ?? config.maxTokens ?? 2048,
        ...config.extraBody,
      };
      if (key) {
        headers.Authorization = `Bearer ${key}`;
      }
    }
    const startedAt = Date.now();
    const controller = new AbortController();
    const timeoutMs = Math.min(
      Math.max(request.timeoutMs ?? DEFAULT_TIMEOUT_MS, 1000),
      MAX_TIMEOUT_MS,
    );
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    request.signal?.addEventListener('abort', onAbort, {once: true});
    let data: any;
    try {
      const send = () =>
        fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      let response = await send();
      if (response.status === 400 && body.max_tokens !== undefined) {
        // Newer OpenAI models refuse these two settings.
        const reason: any = await safeJson(response).catch(() => ({}));
        if (/max_completion_tokens|temperature/.test(reason?.error?.message)) {
          body.max_completion_tokens = body.max_tokens;
          delete body.max_tokens;
          delete body.temperature;
        }
        response = await send();
      }
      if (!response.ok) {
        // An HTML error page must not hide the status.
        const failure: any = await safeJson(response).catch(() => ({}));
        const retryAfter = Number(response.headers?.get?.('retry-after'));
        throw new CloudRequestError(
          redactSecrets(
            failure?.error?.message ||
              failure?.message ||
              `${config.name} HTTP ${response.status}`,
            key,
          ),
          response.status,
          retryAfter > 0 ? Math.min(retryAfter * 1000, 3600000) : undefined,
        );
      }
      data = await safeJson(response);
    } catch (error) {
      // The user pressing stop is not a provider failure.
      if (request.signal?.aborted) {
        throw error;
      }
      const failure = controller.signal.aborted
        ? new CloudRequestError(
            `${config.name} request timed out after ${timeoutMs} ms.`,
            408,
          )
        : error;
      await this.recordResult(
        config.id,
        Date.now() - startedAt,
        false,
        undefined,
        failure,
      );
      throw failure;
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', onAbort);
    }
    let content = '';
    let usage: CloudChatResponse['usage'];
    if (config.kind === 'anthropic') {
      content = (data.content ?? [])
        .filter((x: any) => x.type === 'text')
        .map((x: any) => x.text)
        .join('');
      usage = {
        inputTokens: data.usage?.input_tokens,
        outputTokens: data.usage?.output_tokens,
      };
    } else if (config.kind === 'gemini') {
      content = (data.candidates?.[0]?.content?.parts ?? [])
        .map((x: any) => x.text ?? '')
        .join('');
      usage = {
        inputTokens: data.usageMetadata?.promptTokenCount,
        outputTokens: data.usageMetadata?.candidatesTokenCount,
      };
    } else {
      content = data.choices?.[0]?.message?.content ?? '';
      if (Array.isArray(content))
        content = content.map((x: any) => x.text ?? '').join('');
      usage = {
        inputTokens: data.usage?.prompt_tokens,
        outputTokens: data.usage?.completion_tokens,
      };
    }
    if (!content) {
      const empty = new Error(`${config.name} returned an empty response.`);
      await this.recordResult(
        config.id,
        Date.now() - startedAt,
        false,
        undefined,
        empty,
      );
      throw empty;
    }
    const latencyMs = Date.now() - startedAt;
    await this.recordResult(config.id, latencyMs, true, usage);
    return {
      content,
      providerId: config.id,
      model: config.model,
      usage,
      latencyMs,
    };
  }
}

export const cloudProviderManager = new CloudProviderManager();
export type {
  CloudProviderConfig,
  CloudProviderDraft,
  CloudChatMessage,
  CloudChatRequest,
  CloudChatResponse,
} from './types';
