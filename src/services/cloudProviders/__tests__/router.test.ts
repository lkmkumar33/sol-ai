const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mockStore.set(k, v);
    },
    removeItem: async (k: string) => {
      mockStore.delete(k);
    },
  },
}));

const reply = (status: number, body: unknown) => ({
  ok: status < 300,
  status,
  headers: {get: () => null},
  text: async () => JSON.stringify(body),
});
const ok = reply(200, {choices: [{message: {content: 'OK'}}]});
const ask = {messages: [{role: 'user' as const, content: 'hi'}]};

describe('cloud router', () => {
  let manager: any;
  let ids: string[];
  const fetchMock = jest.fn();

  beforeEach(async () => {
    mockStore.clear();
    global.fetch = fetchMock as any;
    fetchMock.mockReset();
    jest.isolateModules(() => {
      const keychain = require('react-native-keychain');
      keychain.getGenericPassword.mockResolvedValue({
        password: 'secret-key-123',
      });
      manager = require('../CloudProviderManager').cloudProviderManager;
    });
    ids = [];
    for (const [i, name] of ['a', 'b'].entries()) {
      jest.spyOn(Date, 'now').mockReturnValueOnce(1000 + i);
      const list = await manager.save({
        name,
        kind: 'openai-compatible',
        baseUrl: `https://${name}.test/v1`,
        model: 'm',
        enabled: true,
        isPrimary: i === 0,
      });
      ids.push(list[list.length - 1].id);
      jest.restoreAllMocks();
    }
    await manager.setFallbackOrder(ids[1], 1);
  });

  it('never switches while automatic routing is off', async () => {
    fetchMock.mockResolvedValue(reply(503, {}));
    await expect(manager.chat(ask)).rejects.toThrow('HTTP 503');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports the switch when routing is on', async () => {
    await manager.setRouting({autoRouting: true});
    fetchMock.mockResolvedValueOnce(reply(503, {})).mockResolvedValueOnce(ok);
    const result = await manager.chat(ask);
    expect(result.providerId).toBe(ids[1]);
    expect(result.switchedFrom).toBe(ids[0]);
  });

  it('stops on an auth failure with provider wording, and hides the key', async () => {
    await manager.setRouting({autoRouting: true});
    fetchMock.mockResolvedValue(
      reply(401, {error: {message: 'Wrong token secret-key-123'}}),
    );
    await expect(manager.chat({...ask, maxRetries: 3})).rejects.toThrow(
      'Wrong token [REDACTED]',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('skips a connection after three failures until the cooldown ends', async () => {
    await manager.setRouting({autoRouting: true});
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('a.test') ? reply(500, {}) : ok,
    );
    for (let i = 0; i < 3; i++) {
      await manager.chat(ask);
    }
    fetchMock.mockClear();
    await manager.chat(ask);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 61000);
    fetchMock.mockClear();
    fetchMock.mockResolvedValue(ok);
    expect((await manager.chat(ask)).providerId).toBe(ids[0]);
    jest.restoreAllMocks();
  });

  it('keeps the fallback position when a connection is edited', async () => {
    const [, b] = await manager.load();
    const list = await manager.save({...b, name: 'renamed'});
    expect(list[1].fallbackOrder).toBe(1);
  });
});
