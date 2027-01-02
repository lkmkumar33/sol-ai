import type {
  CloudProviderConfig,
  CloudProviderHealth,
  CloudUsageStats,
  RoutingStrategy,
} from './types';

export type CloudErrorKind =
  | 'auth'
  | 'request'
  | 'rate_limit'
  | 'server'
  | 'timeout'
  | 'network'
  | 'other';

/** Keeps the HTTP status, which a provider's own error text usually drops. */
export class CloudRequestError extends Error {
  constructor(
    message: string,
    public status?: number,
    public retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'CloudRequestError';
  }
}

export const classifyCloudError = (error: unknown): CloudErrorKind => {
  const message = error instanceof Error ? error.message : String(error);
  const status =
    (error as {status?: number} | undefined)?.status ??
    Number(message.match(/HTTP (\d{3})/)?.[1] || 0);
  if (status === 401 || status === 403) {
    return 'auth';
  }
  if (
    /unauthorized|(invalid|incorrect).*(api.?key|credential)|api.?key.*(not valid|invalid)|authentication|permission denied|forbidden|api key is missing/i.test(
      message,
    )
  ) {
    return 'auth';
  }
  if (status === 429) {
    return 'rate_limit';
  }
  if (status === 408 || /timed? ?out/i.test(message)) {
    return 'timeout';
  }
  if (status >= 500) {
    return 'server';
  }
  if (status >= 400) {
    return 'request';
  }
  if (/rate.?limit|too many requests/i.test(message)) {
    return 'rate_limit';
  }
  if (
    /network request failed|network error|fetch failed|econn/i.test(message)
  ) {
    return 'network';
  }
  return 'other';
};

export const isRecoverableCloudError = (error: unknown) =>
  ['rate_limit', 'server', 'timeout', 'network'].includes(
    classifyCloudError(error),
  );

export const redactSecrets = (message: string, key?: string) =>
  (key ? message.split(key).join('[REDACTED]') : message)
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/\b(sk|gsk|AIza|nvapi)[-_A-Za-z0-9*]{8,}/g, '[REDACTED]');

export const FAILURES_BEFORE_COOLDOWN = 3;
export const COOLDOWN_MS = 60000;

/** Cooling or rejected-key connections are skipped as fallbacks. */
export const isAvailable = (
  health: CloudProviderHealth | undefined,
  now = Date.now(),
) => health?.status !== 'unauthorized' && !((health?.cooldownUntil ?? 0) > now);

const average = (u?: CloudUsageStats) =>
  u?.successCount
    ? (u.successLatencyMs ?? 0) / u.successCount
    : Number.MAX_SAFE_INTEGER;
const errorRate = (u?: CloudUsageStats) =>
  u?.requestCount ? u.errorCount / u.requestCount : 0;

/**
 * The user's chain is primary, then backup, then numbered fallbacks.
 * Connections outside it are never used. Sorting is stable, so ties keep
 * the user's order.
 */
export const buildRoute = (
  configs: CloudProviderConfig[],
  usage: Record<string, CloudUsageStats>,
  strategy: RoutingStrategy,
  backupId?: string,
): CloudProviderConfig[] => {
  const enabled = configs.filter(c => c.enabled);
  const primary = enabled.find(c => c.isPrimary);
  const backup = enabled.find(c => c.id === backupId && c !== primary);
  const rest = enabled
    .filter(c => c !== primary && c !== backup && c.fallbackOrder != null)
    .sort((a, b) => a.fallbackOrder! - b.fallbackOrder!);
  const chain = [primary, backup, ...rest].filter(
    (c): c is CloudProviderConfig => !!c,
  );
  if (strategy === 'priority') {
    return chain;
  }
  const score = {
    fastest: (c: CloudProviderConfig) => average(usage[c.id]),
    reliable: (c: CloudProviderConfig) => errorRate(usage[c.id]),
    'least-used': (c: CloudProviderConfig) => usage[c.id]?.requestCount ?? 0,
  }[strategy];
  return [...chain].sort((a, b) => score(a) - score(b));
};
