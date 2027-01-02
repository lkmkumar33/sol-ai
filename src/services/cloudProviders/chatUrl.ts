import type {CloudProviderConfig} from './types';

/**
 * The address the chat stores for a connection. For OpenAI-style servers the
 * chat adds "/v1/..." itself. Gemini keeps its own address.
 */
export const chatServerUrlFor = (
  config: Pick<CloudProviderConfig, 'kind' | 'baseUrl'>,
): string => {
  const base = config.baseUrl.replace(/\/+$/, '');
  return config.kind === 'gemini' ? base : base.replace(/\/v1$/, '');
};
