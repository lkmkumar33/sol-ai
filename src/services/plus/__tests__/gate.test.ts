import {purchaseStore} from '../../../store';
import {purchaseStore as shippedPurchaseStore} from '../../../store/PurchaseStore';
import {
  dismissPlus,
  isPlusAvailable,
  isPlusUnlocked,
  isStoreBuild,
  openPlus,
  PLUS_STORE_GATE_MARKER,
  plusGate,
} from '../gate';

describe('Sol AI free feature access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    plusGate.request = null;
  });

  it('keeps every Plus feature unlocked without a purchase', () => {
    // The shared test double says "not bought"; the gate must not care.
    expect(purchaseStore.plusUnlocked).toBe(false);
    expect(shippedPurchaseStore.plusUnlocked).toBe(true);
    expect(isPlusUnlocked()).toBe(true);
  });

  it('does not expose a Plus paywall or request store products', () => {
    openPlus({onUnlocked: jest.fn()});
    expect(isPlusAvailable()).toBe(false);
    expect(plusGate.request).toBeNull();
  });

  it('does not identify the app as a store-gated build', () => {
    expect(isStoreBuild()).toBe(false);
    expect(PLUS_STORE_GATE_MARKER).toBeNull();
  });

  it('can safely dismiss an empty Plus request', () => {
    dismissPlus();
    expect(plusGate.request).toBeNull();
  });
});
