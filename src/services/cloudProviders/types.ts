export type CloudProviderKind =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openai-compatible';

export type CloudProviderConfig = {
  id: string;
  name: string;
  kind: CloudProviderKind;
  baseUrl: string;
  model: string;
  enabled: boolean;
  isPrimary: boolean;
  apiKeyConfigured?: boolean;
  maxTokens?: number;
  temperature?: number;
  headers?: Record<string, string>;
  extraBody?: Record<string, unknown>;
};

export type CloudProviderDraft = Omit<CloudProviderConfig, 'id'> & {
  id?: string;
  apiKey?: string;
};

export type CloudChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};
export type CloudChatRequest = {
  messages: CloudChatMessage[];
  signal?: AbortSignal;
  temperature?: number;
  maxTokens?: number;
  providerId?: string;
  conversationId?: string;
  allowFallback?: boolean;
};
export type CloudChatResponse = {
  content: string;
  providerId: string;
  model: string;
  usage?: {inputTokens?: number; outputTokens?: number};
};
