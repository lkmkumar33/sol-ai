import {OpenAICompletionEngine} from '../../../api/completionEngines';
import {openEventStream} from '../../../api/eventStream';
import {RemoteModelRequestWithdrawnError} from '../../../utils/errors';
import {cloudProviderManager} from '../CloudProviderManager';
import {buildGeminiBody, streamGemini} from '../geminiStream';
import {
  FIRST_WORDS_TIMEOUT_MS,
  neededFromModel,
  RoutedCompletionEngine,
  routeIfConnection,
} from '../routedEngine';
import {CloudRequestError, classifyCloudError} from '../routingPolicy';

jest.mock('../../../api/completionEngines', () => ({
  OpenAICompletionEngine: jest.fn(),
}));
jest.mock('../../../api/eventStream', () => ({openEventStream: jest.fn()}));
jest.mock('../../../api/openai', () => ({
  encodeMessagesForRemote: jest.fn(async (m: any) => m),
}));

const connection = (id: string, extra: any = {}) => ({
  id,
  name: id,
  kind: 'openai-compatible' as const,
  baseUrl: `https://${id}.example/v1`,
  model: `${id}-model`,
  enabled: true,
  isPrimary: false,
  fallbackOrder: 1,
  apiKeyConfigured: true,
  ...extra,
});
const first = connection('first');
const second = connection('second');
const target = {
  serverName: 'first',
  serverUrl: 'https://first.example',
  modelId: 'first-model',
};
const ok = {text: 'hi', content: 'hi', stopped_eos: true};
const params: any = {messages: [{role: 'user', content: 'hello'}]};

let inner: {completion: jest.Mock; stopCompletion: jest.Mock};
let other: {completion: jest.Mock; stopCompletion: jest.Mock};
let record: jest.SpyInstance;
let plan: jest.SpyInstance;

beforeEach(() => {
  inner = {
    completion: jest.fn(async () => ok),
    stopCompletion: jest.fn(async () => {}),
  };
  other = {
    completion: jest.fn(async () => ok),
    stopCompletion: jest.fn(async () => {}),
  };
  (OpenAICompletionEngine as jest.Mock).mockReset().mockReturnValue(other);
  jest
    .spyOn(cloudProviderManager, 'load')
    .mockResolvedValue([first, second] as any);
  jest.spyOn(cloudProviderManager, 'getApiKey').mockResolvedValue('k');
  record = jest
    .spyOn(cloudProviderManager, 'recordChatResult')
    .mockResolvedValue();
  plan = jest
    .spyOn(cloudProviderManager, 'planChat')
    .mockResolvedValue([first, second] as any);
});

afterEach(() => jest.restoreAllMocks());

const engine = (t = target) => new RoutedCompletionEngine(inner, t);

describe('RoutedCompletionEngine', () => {
  it('leaves servers that are not API connections alone', async () => {
    await engine({...target, serverName: 'My llama server'}).completion(params);
    expect(inner.completion).toHaveBeenCalled();
    expect(plan).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('wraps only servers that came from a connection', async () => {
    await expect(routeIfConnection(inner, target)).resolves.toBeInstanceOf(
      RoutedCompletionEngine,
    );
    await expect(
      routeIfConnection(inner, {...target, serverName: 'My llama server'}),
    ).resolves.toBe(inner);
  });

  it('answers with the chosen model when it works', async () => {
    await engine().completion(params);
    expect(inner.completion).toHaveBeenCalled();
    expect(other.completion).not.toHaveBeenCalled();
  });

  it.each([
    new CloudRequestError('Server error: 429', 429),
    new CloudRequestError('Server error: 503', 503),
    new Error('Network error'),
    new Error('Idle timeout: no data received'),
  ])('moves to the next connection after %s', async error => {
    inner.completion.mockRejectedValue(error);
    await expect(engine().completion(params)).resolves.toEqual(ok);
    expect(OpenAICompletionEngine).toHaveBeenCalledWith({
      url: 'https://second.example',
      remoteModelId: 'second-model',
      apiKey: 'k',
    });
    expect(record.mock.calls.map(c => [c[0], c[2]])).toEqual([
      ['first', false],
      ['second', true],
    ]);
  });

  it('does not move on after a rejected key', async () => {
    inner.completion.mockRejectedValue(
      new Error('Unauthorized: Invalid or missing API key'),
    );
    await expect(engine().completion(params)).rejects.toThrow('Unauthorized');
    expect(other.completion).not.toHaveBeenCalled();
  });

  it('does not restart a reply that already began', async () => {
    inner.completion.mockImplementation(async (_p: any, cb: any) => {
      cb({token: 'Hel', content: 'Hel'});
      throw new Error('Network error');
    });
    const onToken = jest.fn();
    await expect(engine().completion(params, onToken)).rejects.toThrow(
      'Network error',
    );
    expect(onToken).toHaveBeenCalledTimes(1);
    expect(other.completion).not.toHaveBeenCalled();
  });

  it('keeps to the chosen model when the route has only it', async () => {
    plan.mockResolvedValue([first]);
    inner.completion.mockRejectedValue(new Error('Network error'));
    await expect(engine().completion(params)).rejects.toThrow('Network error');
    expect(other.completion).not.toHaveBeenCalled();
  });

  it('tries the next one when no words arrive in time', async () => {
    jest.useFakeTimers();
    let release: (value: any) => void = () => {};
    inner.completion.mockReturnValue(new Promise(r => (release = r)));
    inner.stopCompletion.mockImplementation(async () =>
      release({text: '', content: '', interrupted: true}),
    );
    const reply = engine().completion(params);
    await jest.advanceTimersByTimeAsync(FIRST_WORDS_TIMEOUT_MS);
    await expect(reply).resolves.toEqual(ok);
    expect(other.completion).toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('treats Stop as neither a failure nor a reason to switch', async () => {
    let release: (value: any) => void = () => {};
    inner.completion.mockReturnValue(new Promise(r => (release = r)));
    inner.stopCompletion.mockImplementation(async () =>
      release({text: '', content: '', interrupted: true}),
    );
    const routed = engine();
    const reply = routed.completion(params);
    await new Promise(r => setImmediate(r));
    await routed.stopCompletion();
    await expect(reply).resolves.toMatchObject({interrupted: true});
    expect(other.completion).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('stays silent when Stop comes before anything is sent', async () => {
    const routed = engine();
    const reply = routed.completion(params);
    await routed.stopCompletion();
    await expect(reply).rejects.toBeInstanceOf(
      RemoteModelRequestWithdrawnError,
    );
    expect(inner.completion).not.toHaveBeenCalled();
  });

  it('says so when every connection fails', async () => {
    inner.completion.mockRejectedValue(new Error('Network error'));
    other.completion.mockRejectedValue(new Error('Network error'));
    await expect(engine().completion(params)).rejects.toThrow(
      'All your configured models failed',
    );
  });

  it('works out what a request needs', () => {
    expect(
      neededFromModel({
        messages: [{content: [{type: 'image_url'}]}],
        tools: [{}],
      }),
    ).toEqual(['image', 'tools']);
  });
});

describe('planChat', () => {
  beforeEach(() => plan.mockRestore());

  const setup = (autoRouting: boolean) => {
    const manager = cloudProviderManager as any;
    manager.configs = [
      first,
      second,
      connection('off', {enabled: false}),
      connection('blind', {capabilities: {image: false}}),
      connection('keyless', {apiKeyConfigured: false}),
    ];
    manager.usage = {};
    manager.health = {};
    jest.spyOn(manager, 'loadTelemetry').mockResolvedValue(undefined);
    jest
      .spyOn(cloudProviderManager, 'getRouting')
      .mockResolvedValue({autoRouting, strategy: 'priority'});
  };

  it('uses only the chosen connection unless routing is on', async () => {
    setup(false);
    const route = await cloudProviderManager.planChat('first');
    expect(route.map(c => c.id)).toEqual(['first']);
  });

  it('adds usable fallbacks when routing is on', async () => {
    setup(true);
    const route = await cloudProviderManager.planChat('first', ['image']);
    expect(route.map(c => c.id)).toEqual(['first', 'second']);
  });
});

describe('Gemini streaming', () => {
  const request = {
    baseUrl: 'https://g.example/v1beta',
    apiKey: 'secret-key',
    model: 'gem',
    messages: [
      {role: 'system', content: 'be brief'},
      {role: 'user', content: 'a'},
      {
        role: 'user',
        content: [
          {type: 'image_url', image_url: {url: 'data:image/png;base64,QUJD'}},
        ],
      },
    ],
    timeoutMs: 1000,
  };
  const open = openEventStream as jest.Mock;

  it('builds the request Gemini expects', () => {
    const body = buildGeminiBody(request);
    expect(body.systemInstruction).toEqual({parts: [{text: 'be brief'}]});
    expect(body.contents).toEqual([
      {
        role: 'user',
        parts: [
          {text: 'a'},
          {inlineData: {mimeType: 'image/png', data: 'QUJD'}},
        ],
      },
    ]);
  });

  it('streams text and keeps the key out of the address', async () => {
    open.mockImplementation((_url, _init, handlers) => {
      handlers.onOpen(200);
      handlers.onEvents([{candidates: [{content: {parts: [{text: 'Hel'}]}}]}]);
      handlers.onLoad([
        {
          candidates: [
            {content: {parts: [{text: 'lo'}]}, finishReason: 'STOP'},
          ],
          usageMetadata: {promptTokenCount: 4, candidatesTokenCount: 2},
        },
      ]);
      return {close: jest.fn()};
    });
    const seen: string[] = [];
    const result = await streamGemini(request, undefined, d =>
      seen.push(d.token as string),
    );
    expect(seen).toEqual(['Hel', 'lo']);
    expect(result).toMatchObject({
      content: 'Hello',
      tokens_evaluated: 4,
      tokens_predicted: 2,
    });
    expect(open.mock.calls[0][0]).not.toContain('secret-key');
  });

  it.each([
    {promptFeedback: {blockReason: 'SAFETY'}},
    {candidates: [{finishReason: 'SAFETY'}]},
  ])('does not treat a blocked request as an outage', async event => {
    open.mockImplementation((_url, _init, handlers) => {
      handlers.onLoad([event]);
      return {close: jest.fn()};
    });
    const error = await streamGemini(request).catch(e => e);
    expect(error.message).toContain('blocked');
    expect(classifyCloudError(error)).toBe('request');
  });

  it('reports a rejected key without printing it', async () => {
    open.mockImplementation((_url, _init, handlers) => {
      handlers.onHttpError(
        400,
        '{"error":{"message":"API key not valid: secret-key"}}',
      );
      return {close: jest.fn()};
    });
    const error = await streamGemini(request).catch(e => e);
    expect(classifyCloudError(error)).toBe('auth');
    expect(error.message).not.toContain('secret-key');
  });
});
