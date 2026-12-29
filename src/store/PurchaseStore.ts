/**
 * Sol AI is a completely free project. This tiny local entitlement facade
 * preserves compatibility with Plus feature consumers without billing SDKs,
 * account linking, creator purchases, or remote entitlement APIs.
 */
export type Availability = 'initializing' | 'ready' | 'unavailable';
export type PlusFlow = 'idle' | 'paying' | 'pending';

export const purchaseStore = {
  plusUnlocked: true,
  plusPending: false,
  plusFlow: 'idle' as PlusFlow,
  plusChecked: true,
  plusProductsLoading: false,
  availability: 'ready' as Availability,
  showsLicenseNotice: false,
  isRestoring: false,
  plusProducts: [] as Array<{productId: string; displayPrice?: string}>,
  products: new Map<string, unknown>(),
  retryPlusProducts: () => undefined,
  buyPlus: async (
    _productId: string,
  ): Promise<'success' | 'error' | 'pending' | 'cancelled'> => 'success',
  restore: async (): Promise<{queryOk: boolean}> => ({queryOk: true}),
};
