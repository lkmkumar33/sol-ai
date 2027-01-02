/**
 * Test-only stand-in for a store-gated gate.ts. The app ships ungated (see
 * gate.test.ts). The Plus screens and lock handling are still in the code,
 * so their tests use this to keep exercising both locked and unlocked states.
 */
export const mockGatedPlusGate = () => {
  const actual = jest.requireActual('../../src/services/plus/gate');
  const {runInAction} = jest.requireActual('mobx');
  const store = () => jest.requireMock('../../src/store').purchaseStore;
  const isStoreBuild = () => (global as any).__PLUS_STORE_GATE__ !== false;
  const isPlusAvailable = () =>
    isStoreBuild() &&
    jest.requireActual('../../src/services/plus/shipped').shippedPlusFeatures()
      .length > 0;
  return {
    __esModule: true,
    ...actual,
    isStoreBuild,
    isPlusAvailable,
    isPlusUnlocked: () => !isStoreBuild() || store().plusUnlocked,
    openPlus: (opts: {onUnlocked?: () => void} = {}) => {
      if (!isPlusAvailable()) {
        return;
      }
      runInAction(() => {
        if (actual.plusGate.request === null) {
          store().retryPlusProducts();
        }
        actual.plusGate.request = {onUnlocked: opts.onUnlocked};
      });
    },
  };
};
