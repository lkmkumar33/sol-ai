# Sol AI 1.1: Advanced AI Gateway (source update, not a built release)

## Added
- Strategies: priority, fastest, reliable, least-used. Cost-based routing is not included (no price data).
- Primary, backup and numbered fallbacks. Nothing outside that chain is used.
- Automatic routing is off by default. A response records `switchedFrom` when another connection answered; no screen displays it yet.
- Three consecutive recoverable failures pause a connection for 60 s (or the provider's Retry-After). The next request after that tries it again. No background polling.
- A rejected key stops the request and keeps that connection out of fallback until it is saved or tested successfully.
- Capability detection from OpenAI-style /models, only for fields the provider reports.
- Local loopback endpoints work without an API key.

## Fixed
- 401/403 with provider-specific wording could be retried or fail over.
- Provider error text could carry the key into stored diagnostics.
- Editing a connection erased its fallback position and capabilities.
- Cancelled requests were counted as provider errors.
- ESLint errors in the gateway files.

## Limits
- The chat screen does NOT use the router. In app code, only "Test model" calls the gateway's chat method.
- Fastest and reliable rely on history from gateway requests, so they have little data today.
- App version strings are unchanged.

## Checks
- TypeScript: PASS. ESLint: PASS (0 errors, 87 warnings).
- Jest: 8,641 passed, 2 skipped, 1 FAILED (iOS Podfile test needs Ruby).
- Android build, device run, real providers, real local model server: NOT TESTED.
- Orb and voice files: unchanged (see changed file list below).

## Changed files against the Gateway Integration ZIP
    Files ../gw.orig/src/components/CloudProvidersSettings/CloudProvidersSettings.tsx and ./src/components/CloudProvidersSettings/CloudProvidersSettings.tsx differ
    Files ../gw.orig/src/services/cloudProviders/CloudProviderManager.ts and ./src/services/cloudProviders/CloudProviderManager.ts differ
    Only in ./src/services/cloudProviders/__tests__: router.test.ts
    Files ../gw.orig/src/services/cloudProviders/__tests__/routingPolicy.test.ts and ./src/services/cloudProviders/__tests__/routingPolicy.test.ts differ
    Files ../gw.orig/src/services/cloudProviders/routingPolicy.ts and ./src/services/cloudProviders/routingPolicy.ts differ
    Files ../gw.orig/src/services/cloudProviders/types.ts and ./src/services/cloudProviders/types.ts differ
    Files ../gw.orig/src/services/cloudProviders/useInChat.ts and ./src/services/cloudProviders/useInChat.ts differ
