import type {CloudProviderConfig} from './types';

/** The models chosen on a connection, without blanks or repeats. */
export const modelsOf = (
  config: Pick<CloudProviderConfig, 'model' | 'models'>,
): string[] => [
  ...new Set(
    (config.models?.length ? config.models : [config.model])
      .map(id => id.trim())
      .filter(Boolean),
  ),
];
