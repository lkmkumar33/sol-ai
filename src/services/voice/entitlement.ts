import {makeAutoObservable, observable} from 'mobx';

/** Where voice mode learns whether it is paid for. */
export interface VoiceEntitlementSource {
  /** Read inside a MobX reaction, so an observable source re-renders. */
  isUnlocked(): boolean;
  /** Opens the feature-access information flow when the feature is unavailable. */
  openPaywall(opts: {onUnlocked: () => void}): void;
}

/**
 * Voice mode reads a small local entitlement interface. Sol AI currently
 * supplies an always-unlocked implementation.
 */
export class VoiceEntitlement {
  source: VoiceEntitlementSource;

  constructor(defaultSource: VoiceEntitlementSource) {
    this.source = defaultSource;
    makeAutoObservable(this, {source: observable.ref});
  }

  register(source: VoiceEntitlementSource): void {
    this.source = source;
  }
}
