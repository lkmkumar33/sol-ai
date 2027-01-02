const mockFind = jest.fn();

jest.mock('../../database', () => ({
  database: {
    write: (callback: () => Promise<unknown>) => callback(),
    collections: {
      get: () => ({
        find: (id: string) => mockFind(id),
      }),
    },
  },
}));

import {studioRepository} from '../StudioRepository';

const makeRecord = () => {
  const record: Record<string, unknown> & {
    update: (mutator: (r: any) => void) => Promise<unknown>;
    toStudio: () => unknown;
  } = {
    description: 'Tells stories',
    originalSystemPrompt: 'You are {{hero}}.',
    pact: '{"talents":[{"name":"web_search","necessity":"required"}]}',
    greeting: '{"text":"Hello"}',
    defaultModel: '{"id":"a/m1"}',
    generationSettings: '{"temperature":0.5}',
    update: async mutator => {
      mutator(record);
      return record;
    },
    toStudio: () => ({}),
  };
  return record;
};

describe('StudioRepository.updateStudio', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('writes every clear value past the undefined guard', async () => {
    const record = makeRecord();
    mockFind.mockResolvedValue(record);

    await studioRepository.updateStudio('local-1', {
      pact: {talents: []},
      description: '',
      originalSystemPrompt: '',
      greeting: null,
      defaultModel: null,
    });

    expect(mockFind).toHaveBeenCalledWith('local-1');
    expect(record).toMatchObject({
      pact: '{"talents":[]}',
      description: '',
      originalSystemPrompt: '',
    });
    expect(record).toHaveProperty('greeting', undefined);
    expect(record).toHaveProperty('defaultModel', undefined);
  });

  it('leaves fields that are not in the update', async () => {
    const record = makeRecord();
    mockFind.mockResolvedValue(record);

    await studioRepository.updateStudio('local-1', {name: 'Renamed'});

    expect(record).toMatchObject({
      name: 'Renamed',
      greeting: '{"text":"Hello"}',
      defaultModel: '{"id":"a/m1"}',
      generationSettings: '{"temperature":0.5}',
    });
  });
});
