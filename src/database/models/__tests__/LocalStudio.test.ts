import LocalStudio from '../LocalStudio';

/**
 * LocalStudio is a WatermelonDB model, but its `pact` / `greeting` round-trip
 * logic is pure JSON-stringify/parse via getters. Under the jest mock for
 * watermelondb decorators (see __mocks__/external/@nozbe/watermelondb/
 * decorators.js) fields are just plain instance properties, so we can set
 * them directly and exercise toStudio() / getters without a real DB.
 */
function makeStudio(raw: Record<string, any> = {}): LocalStudio {
  // WatermelonDB decorators are no-ops in the jest mock, so a plain object
  // with LocalStudio.prototype is enough to exercise the pure-JS round-trip.
  const base: Record<string, any> = {
    name: 'Test',
    systemPrompt: '',
    isSystemPromptChanged: false,
    useAIPrompt: false,
    source: 'local',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    ...raw,
  };
  const instance = Object.create(LocalStudio.prototype);
  for (const [k, v] of Object.entries(base)) {
    Object.defineProperty(instance, k, {
      value: v,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }
  return instance as LocalStudio;
}

describe('LocalStudio.toStudio - pact / greeting round-trip', () => {
  it('serializes pact via safeStringify and parses via getter', () => {
    const pactData = {
      talents: [
        {name: 'render_html', necessity: 'required'},
        {name: 'calculate', necessity: 'optional'},
      ],
    };
    const stringified = LocalStudio.safeStringify(pactData);
    expect(stringified).toBe(
      '{"talents":[{"name":"render_html","necessity":"required"},{"name":"calculate","necessity":"optional"}]}',
    );

    const studio = makeStudio({pact: stringified});
    expect(studio.pactObject).toEqual(pactData);
    const view = studio.toStudio();
    expect(view.pact).toEqual(pactData);
  });

  it('serializes greeting via safeStringify and parses via getter', () => {
    const stringified = LocalStudio.safeStringify({text: 'hi there'});
    expect(stringified).toBe('{"text":"hi there"}');

    const studio = makeStudio({greeting: stringified});
    expect(studio.greetingObject).toEqual({text: 'hi there'});
    expect(studio.toStudio().greeting).toEqual({text: 'hi there'});
  });

  it('round-trips greeting.suggestedPrompts alongside text', () => {
    const full = {
      text: 'hi there',
      suggestedPrompts: ['Tell me a joke', 'Summarize this'],
    };
    const studio = makeStudio({greeting: LocalStudio.safeStringify(full)});
    expect(studio.greetingObject).toEqual(full);
    expect(studio.toStudio().greeting).toEqual(full);
  });

  it('returns undefined when pact/greeting are unset', () => {
    const studio = makeStudio({});
    expect(studio.pactObject).toBeUndefined();
    expect(studio.greetingObject).toBeUndefined();
    const view = studio.toStudio();
    expect(view.pact).toBeUndefined();
    expect(view.greeting).toBeUndefined();
  });

  it('safeStringify returns undefined for null/undefined (preserves absence)', () => {
    expect(LocalStudio.safeStringify(undefined)).toBeUndefined();
    expect(LocalStudio.safeStringify(null)).toBeUndefined();
  });

  it('getters are defensive against malformed JSON', () => {
    const studio = makeStudio({pact: 'not json', greeting: '{bad'});
    expect(studio.pactObject).toBeUndefined();
    expect(studio.greetingObject).toBeUndefined();
  });

  it('safeStringifyArray always returns a string (never undefined)', () => {
    expect(LocalStudio.safeStringifyArray([])).toBe('[]');
    expect(LocalStudio.safeStringifyArray(['a', 'b'])).toBe('["a","b"]');
  });
});
