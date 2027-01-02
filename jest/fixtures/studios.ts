import type {Studio} from '../../src/types/studio';

/** Factory for a fully local Sol Studio creation used by UI and store tests. */
export const createStudio = (overrides: Partial<Studio> = {}): Studio => ({
  type: 'local',
  id: 'local-studio',
  name: 'Test AI Assistant',
  description: 'A locally saved AI assistant.',
  systemPrompt: 'You are a helpful assistant.',
  isSystemPromptChanged: false,
  useAIPrompt: false,
  parameters: {},
  parameterSchema: [],
  capabilities: {},
  source: 'local',
  ...overrides,
});
