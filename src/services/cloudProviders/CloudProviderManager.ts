import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import type {
  CloudChatRequest,
  CloudChatResponse,
  CloudProviderConfig,
  CloudProviderDraft,
} from './types';

const CONFIG_KEY = 'sol.cloudProviders.v1';
const KEYCHAIN_SERVICE = 'ai.sol.cloud-provider';
const CONVERSATION_PROVIDER_KEY = 'sol.cloudProviders.conversationSelection.v1';
const DEFAULTS: CloudProviderConfig[] = [
  {
    id: 'openai',
    name: 'OpenAI / GPT',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    enabled: false,
    isPrimary: false,
  },
  {
    id: 'anthropic',
    name: 'Anthropic / Claude',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-20250514',
    enabled: false,
    isPrimary: false,
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    kind: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash',
    enabled: false,
    isPrimary: false,
  },
  {
    id: 'grok',
    name: 'xAI / Grok',
    kind: 'openai-compatible',
    baseUrl: 'https://api.x.ai/v1',
    model: 'grok-3-mini',
    enabled: false,
    isPrimary: false,
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    kind: 'openai-compatible',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    model: 'meta/llama-3.3-70b-instruct',
    enabled: false,
    isPrimary: false,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (GPT / Claude / Gemini / Meta and more)',
    kind: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4.1-mini',
    enabled: false,
    isPrimary: false,
  },
];

const normaliseBaseUrl = (value: string) => value.trim().replace(/\/+$/, '');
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

  async load(): Promise<CloudProviderConfig[]> {
    if (!this.loaded) {
      try {
        const raw = await AsyncStorage.getItem(CONFIG_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as CloudProviderConfig[];
          this.configs = [
            ...DEFAULTS.map(d => saved.find(s => s.id === d.id) ?? d),
            ...saved.filter(s => !DEFAULTS.some(d => d.id === s.id)),
          ];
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
    const id = draft.id || `custom-${Date.now()}`;
    const existing = this.configs.find(c => c.id === id);
    const config: CloudProviderConfig = {
      id,
      name: draft.name.trim(),
      kind: draft.kind,
      baseUrl: normaliseBaseUrl(draft.baseUrl),
      model: draft.model.trim(),
      enabled: !!draft.enabled,
      isPrimary: !!draft.isPrimary,
      maxTokens: draft.maxTokens,
      temperature: draft.temperature,
      headers: draft.headers,
      extraBody: draft.extraBody,
      apiKeyConfigured: existing?.apiKeyConfigured,
    };
    if (!config.name || !config.baseUrl || !config.model)
      throw new Error('Name, Base URL and Model ID are required.');
    if (!/^https:\/\//i.test(config.baseUrl))
      throw new Error('Provider Base URL must use HTTPS.');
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
      enabled: c.id === id ? true : c.enabled,
    }));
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

  async chat(request: CloudChatRequest): Promise<CloudChatResponse> {
    await this.load();
    const selectedId =
      request.providerId ??
      (request.conversationId
        ? await this.getConversationProvider(request.conversationId)
        : undefined);
    const primary = selectedId
      ? this.configs.find(c => c.id === selectedId && c.enabled)
      : this.configs.find(c => c.enabled && c.isPrimary);
    if (!primary)
      throw new Error(
        selectedId
          ? 'The provider selected for this conversation is not enabled.'
          : 'No cloud provider is selected. Enable one in Settings → Cloud AI Providers.',
      );

    // A single provider is always used unless the user explicitly opted into
    // fallback for this request. Never silently incur another provider's cost.
    const candidates = request.allowFallback
      ? [primary, ...this.configs.filter(c => c.enabled && c.id !== primary.id)]
      : [primary];
    let lastError: unknown;
    for (const config of candidates) {
      try {
        return await this.requestProvider(config, request);
      } catch (error) {
        lastError = error;
        if (request.signal?.aborted || !request.allowFallback) throw error;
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
    if (!credentials) throw new Error(`${config.name}: API key is missing.`);
    const key = credentials.password;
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
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
    } else if (config.kind === 'gemini') {
      url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;
      headers['x-goog-api-key'] = key;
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
      url = `${config.baseUrl}/chat/completions`;
      body = {
        model: config.model,
        messages: request.messages,
        temperature: request.temperature ?? config.temperature ?? 0.7,
        max_tokens: request.maxTokens ?? config.maxTokens ?? 2048,
        ...config.extraBody,
      };
      headers.Authorization = `Bearer ${key}`;
    }
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: request.signal,
    });
    const data: any = await safeJson(response);
    if (!response.ok)
      throw new Error(
        data?.error?.message ||
          data?.message ||
          `${config.name} HTTP ${response.status}`,
      );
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
    if (!content) throw new Error(`${config.name} returned an empty response.`);
    return {content, providerId: config.id, model: config.model, usage};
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
