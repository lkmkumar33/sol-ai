import {runInAction} from 'mobx';

jest.unmock('../ModelStore');
import {modelStore} from '../ModelStore';
import {serverStore} from '../ServerStore';

describe('restoring the chosen cloud model', () => {
  const id = 'server-1/gpt';
  let select: jest.SpyInstance;
  const original = modelStore.setRemoteModel;

  beforeEach(() => {
    runInAction(() => {
      modelStore.activeModelId = undefined;
      modelStore.lastRemoteModelId = id;
      serverStore.servers = [];
      serverStore.userSelectedModels = [];
    });
    select = jest.fn().mockResolvedValue(undefined) as any;
    modelStore.setRemoteModel = select as any;
  });
  afterAll(() => {
    modelStore.setRemoteModel = original;
  });

  it('selects it once its server has loaded', async () => {
    modelStore.restoreRemoteModel();
    expect(select).not.toHaveBeenCalled();
    runInAction(() => {
      serverStore.servers = [{id: 'server-1', name: 'x', url: 'https://x'}];
      serverStore.userSelectedModels = [
        {serverId: 'server-1', remoteModelId: 'gpt'},
      ];
    });
    await new Promise(resolve => setImmediate(resolve));
    expect(select).toHaveBeenCalledWith(expect.objectContaining({id}));
  });
});
