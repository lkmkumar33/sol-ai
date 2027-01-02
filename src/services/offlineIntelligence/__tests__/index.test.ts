import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addKnowledge,
  buildOfflineContext,
  clearOfflineIntelligence,
  listKnowledge,
  listMemories,
  rememberFromUserMessage,
} from '..';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  multiRemove: jest.fn(),
}));
jest.mock('uuid', () => ({v4: () => `id-${Math.random()}`}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
let data: Record<string, string>;
beforeEach(() => {
  data = {};
  storage.removeItem.mockImplementation(async key => {
    delete data[key];
  });
  storage.getItem.mockImplementation(async key => data[key] ?? null);
  storage.setItem.mockImplementation(async (key, value) => {
    data[key] = value;
  });
  storage.multiRemove.mockImplementation(async keys => {
    keys.forEach(key => delete data[key]);
  });
});

describe('offline intelligence', () => {
  it('persists user knowledge and retrieves relevant records', async () => {
    await addKnowledge({
      title: 'Qwen project model',
      content: 'The project uses Qwen3-4B Q4 GGUF with llama.cpp.',
    });
    const context = await buildOfflineContext(
      'Which model does my Qwen project use?',
    );
    expect(context).toContain('Qwen3-4B Q4 GGUF');
  });

  it('preserves the old record but marks the newer matching record active', async () => {
    const oldRecord = await addKnowledge({
      title: 'Project embedding model',
      content: 'The project embedding model is MiniLM.',
    });
    const newRecord = await addKnowledge({
      title: 'Project embedding model',
      content: 'The project embedding model is BGE-small-en-v1.5.',
      kind: 'correction',
    });
    const records = await listKnowledge();
    expect(records.find(item => item.id === oldRecord.id)?.active).toBe(false);
    expect(records.find(item => item.id === newRecord.id)?.active).toBe(true);
    expect(newRecord.supersedes).toBe(oldRecord.id);
  });

  it('automatically stores durable first-person facts outside conversations', async () => {
    await rememberFromUserMessage(
      'My project is called Sol Assistant and uses Qwen3-4B.',
    );
    expect(await listMemories()).toHaveLength(1);
    await rememberFromUserMessage('The weather is nice today.');
    expect(await listMemories()).toHaveLength(1);
  });

  it('clears knowledge and memories without touching chat data', async () => {
    await addKnowledge({content: 'Keep this local fact'});
    await clearOfflineIntelligence();
    expect(await listKnowledge()).toHaveLength(0);
    expect(await listMemories()).toHaveLength(0);
  });
});

describe('offline store safety', () => {
  it('keeps both notes when two different notes share most words', async () => {
    await addKnowledge({content: "My sister's birthday is in May"});
    await addKnowledge({content: "My brother's birthday is in May"});
    expect((await listKnowledge()).filter(item => item.active)).toHaveLength(2);
  });

  it('does not overwrite the store when it cannot be read', async () => {
    await addKnowledge({content: 'Keep this local fact'});
    storage.getItem.mockRejectedValueOnce(new Error('row too big'));
    await expect(addKnowledge({content: 'Another fact'})).rejects.toThrow();
    expect(await listKnowledge()).toHaveLength(1);
  });

  it('refuses an entry that would make the store unreadable', async () => {
    await expect(
      addKnowledge({content: 'a'.repeat(2_000_000)}),
    ).rejects.toThrow('too large');
    expect(await listKnowledge()).toHaveLength(0);
  });
});
