import {observable, runInAction} from 'mobx';

import {purchaseStore} from '../../store';

export interface PlusRequest {
  onUnlocked?: () => void;
}

export const plusGate = observable(
  {request: null as PlusRequest | null},
  {request: observable.ref},
);

let returnFocusOnClose = false;

export const shouldReturnFocusOnClose = (): boolean => returnFocusOnClose;

// Sol AI is distributed as a fully free project. Keep every shipped feature available without an account, payment, or remote entitlement check.
export const isPlusAvailable = (): boolean => false;

export const isPlusUnlocked = (): boolean => true;

export const isStoreBuild = (): boolean => false;

// Release verification uses this marker to ensure no Plus store gate ships.
export const PLUS_STORE_GATE_MARKER = null;

export const openPlus = (opts: PlusRequest = {}): void => {
  if (!isPlusAvailable()) {
    return;
  }
  runInAction(() => {
    if (plusGate.request === null) {
      purchaseStore.retryPlusProducts();
    }
    plusGate.request = {onUnlocked: opts.onUnlocked};
  });
};

export const dismissPlus = (): void => {
  const onUnlocked = plusGate.request?.onUnlocked;
  const unlocked = purchaseStore.plusUnlocked;
  runInAction(() => {
    returnFocusOnClose = !(unlocked && onUnlocked);
    plusGate.request = null;
  });
  if (unlocked) {
    onUnlocked?.();
  }
};
