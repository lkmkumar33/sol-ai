export const mockPurchaseStore = {
  plusUnlocked: false,
  plusPending: false,
  plusFlow: 'idle' as 'idle' | 'paying' | 'pending',
  plusChecked: true,
  plusProductsLoading: false,
  availability: 'ready' as 'initializing' | 'ready' | 'unavailable',
  showsLicenseNotice: false,
  isRestoring: false,
  plusProducts: [] as Array<{productId: string; displayPrice?: string}>,
  products: new Map<string, {productId: string; displayPrice?: string}>(),
  retryPlusProducts: jest.fn(),
  syncProducts: jest.fn(),
  buyPlus: jest.fn(),
  restore: jest.fn(),
  reset() {
    this.plusUnlocked = false;
    this.plusPending = false;
    this.plusFlow = 'idle';
    this.plusChecked = true;
    this.plusProductsLoading = false;
    this.availability = 'ready';
    this.showsLicenseNotice = false;
    this.isRestoring = false;
    this.plusProducts = [];
    this.products.clear();
    this.retryPlusProducts.mockReset();
    this.syncProducts.mockReset();
    this.buyPlus.mockReset();
    this.restore.mockReset();
  },
};
