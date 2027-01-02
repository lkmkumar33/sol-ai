import type {Studio, StudioUpdate} from '../../src/types/studio';

const makeLocalStudio = (overrides: Partial<Studio> = {}): Studio => ({
  type: 'local',
  id: 'mock-local-studio',
  name: 'Mock AI Assistant',
  systemPrompt: 'You are a helpful assistant.',
  isSystemPromptChanged: false,
  useAIPrompt: false,
  parameters: {},
  parameterSchema: [],
  capabilities: {},
  source: 'local',
  ...overrides,
});

export const mockStudioStore = {
  studios: [] as Studio[],
  ready: Promise.resolve(),
  createStudio: jest.fn(
    async (data: Omit<Studio, 'id' | 'created_at' | 'updated_at'>) => {
      const studio = makeLocalStudio({...data, id: `local-${Date.now()}`});
      mockStudioStore.studios.push(studio);
      return studio;
    },
  ),
  updateStudio: jest.fn(async (id: string, updates: StudioUpdate) => {
    const index = mockStudioStore.studios.findIndex(studio => studio.id === id);
    if (index >= 0)
      mockStudioStore.studios[index] = {
        ...mockStudioStore.studios[index],
        ...updates,
      } as Studio;
  }),
  deleteStudio: jest.fn(async (id: string) => {
    mockStudioStore.studios = mockStudioStore.studios.filter(
      studio => studio.id !== id,
    );
  }),
  getStudios: () => mockStudioStore.studios,
  getLocalStudios: () => mockStudioStore.studios,
  getAllStudios: () => mockStudioStore.studios,
  getStudioById: (id: string) =>
    mockStudioStore.studios.find(studio => studio.id === id),
  reset() {
    mockStudioStore.studios = [];
    mockStudioStore.createStudio.mockClear();
    mockStudioStore.updateStudio.mockClear();
    mockStudioStore.deleteStudio.mockClear();
  },
};
