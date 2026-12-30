import {makeAutoObservable} from 'mobx';

import {PLUS_PRODUCT_IDS} from '../../src/services/plus/catalog';

type Product = {productId: string; displayPrice?: string};

class MockPurchaseStore {
  plusUnlocked = false;
  plusPending = false;
  plusFlow: 'idle' | 'paying' | 'pending' = 'idle';
  plusChecked = true;
  plusProductsLoading = false;
  availability: 'initializing' | 'ready' | 'unavailable' = 'ready';
  showsLicenseNotice = false;
  isRestoring = false;
  products = new Map<string, Product>();

  retryPlusProducts = jest.fn();
  syncProducts = jest.fn();
  buyPlus = jest.fn();
  restore = jest.fn();

  // Observable, so screens re-render when a test changes the purchase state.
  constructor() {
    makeAutoObservable(this, {
      retryPlusProducts: false,
      syncProducts: false,
      buyPlus: false,
      restore: false,
    });
  }

  get plusProducts(): Product[] {
    return PLUS_PRODUCT_IDS.flatMap(id => {
      const product = this.products.get(id);
      return product ? [product] : [];
    });
  }

  reset() {
    this.plusUnlocked = false;
    this.plusPending = false;
    this.plusFlow = 'idle';
    this.plusChecked = true;
    this.plusProductsLoading = false;
    this.availability = 'ready';
    this.showsLicenseNotice = false;
    this.isRestoring = false;
    this.products.clear();
    this.retryPlusProducts.mockReset();
    this.syncProducts.mockReset();
    this.buyPlus.mockReset().mockResolvedValue('purchased');
    this.restore.mockReset().mockResolvedValue({queryOk: true});
  }
}

export const mockPurchaseStore = new MockPurchaseStore();
