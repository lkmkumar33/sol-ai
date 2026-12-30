import {isRecoverableCloudError} from '../routingPolicy';

describe('cloud gateway retry and fallback policy', () => {
  it('does not retry authentication and permission failures', () => {
    expect(
      isRecoverableCloudError(new Error('Unauthorized: invalid API key')),
    ).toBe(false);
    expect(isRecoverableCloudError(new Error('Provider HTTP 403'))).toBe(false);
    expect(isRecoverableCloudError(new Error('Provider HTTP 401'))).toBe(false);
  });

  it('allows recovery for rate limits, server errors and timeouts', () => {
    expect(isRecoverableCloudError(new Error('Provider HTTP 429'))).toBe(true);
    expect(isRecoverableCloudError(new Error('Provider HTTP 503'))).toBe(true);
    expect(isRecoverableCloudError(new Error('request timed out'))).toBe(true);
  });

  it('does not retry malformed requests', () => {
    expect(isRecoverableCloudError(new Error('Provider HTTP 400'))).toBe(false);
    expect(isRecoverableCloudError(new Error('Provider HTTP 422'))).toBe(false);
  });
});
