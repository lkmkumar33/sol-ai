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
  /** Every model chosen for chat. `model` is the first of them. */
  models?: string[];
  isPrimary: boolean;
  apiKeyConfigured?: boolean;
  maxTokens?: number;
  temperature?: number;
  headers?: Record<string, string>;
  extraBody?: Record<string, unknown>;
  /** Optional user-defined fallback order; never populated automatically. */
  fallbackOrder?: number;
  capabilities?: Partial<CloudModelCapabilities>;
};

export type CloudModelCapabilities = {
  text: boolean;
  image: boolean;
  tools: boolean;
  structuredOutput: boolean;
  audioInput: boolean;
  audioOutput: boolean;
  streaming: boolean;
};

export type CloudProviderHealth = {
  status:
    | 'unknown'
    | 'healthy'
    | 'rate_limited'
    | 'unauthorized'
    | 'unavailable'
    | 'timeout'
    | 'error';
  latencyMs?: number;
  checkedAt: number;
  message?: string;
  consecutiveFailures?: number;
  cooldownUntil?: number;
};

export type RoutingStrategy =
  | 'priority'
  | 'fastest'
  | 'reliable'
  | 'least-used';

export type RoutingSettings = {
  /** Off until the user turns it on. */
  autoRouting: boolean;
  strategy: RoutingStrategy;
  backupProviderId?: string;
};

export type CloudUsageStats = {
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  estimatedRequests: number;
  totalLatencyMs: number;
  errorCount: number;
  lastSuccessAt?: number;
  successCount?: number;
  successLatencyMs?: number;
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
  /** Ordered provider IDs. Used only when allowFallback is explicitly true. */
  fallbackProviderIds?: string[];
  maxRetries?: number;
  timeoutMs?: number;
  /** Connections marked as lacking one of these are skipped as fallbacks. */
  requires?: (keyof CloudModelCapabilities)[];
};
export type CloudChatResponse = {
  content: string;
  providerId: string;
  model: string;
  usage?: {inputTokens?: number; outputTokens?: number};
  latencyMs?: number;
  /** Set when another connection answered, so the UI can say so. */
  switchedFrom?: string;
};
