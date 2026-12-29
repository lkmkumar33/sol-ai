import {act, renderHook} from '@testing-library/react-hooks';

import {chatSessionStore, modelStore} from '../../store';
import {registerDefaultTalents} from '../../services/talents';
import type {Studio} from '../../types/studio';

import {useStudioLoadHint} from '../useStudioLoadHint';

// talentRegistry (src/services/talents) is the real singleton in Jest — only
// src/services/index is centrally mocked. Register the built-in engines so
// render_html (recommendedContextTokens=4096) and the light engines
// (datetime/calculate, no field) are available.
registerDefaultTalents();

const setNCtx = (n: number | undefined) => {
  (modelStore as any).activeContextSettings =
    n === undefined ? undefined : {n_ctx: n};
};

const studioWith = (talentNames: string[]): Studio =>
  ({
    id: 'studio-1',
    pact: {
      talents: talentNames.map(name => ({name, required: true})),
    },
  }) as unknown as Studio;

describe('useStudioLoadHint', () => {
  beforeEach(() => {
    chatSessionStore.studioLoadHintSeen = new Set();
    (chatSessionStore.markStudioLoadHintSeen as jest.Mock).mockImplementation(
      (sig: string) => {
        chatSessionStore.studioLoadHintSeen.add(sig);
      },
    );
    setNCtx(2048);
  });

  afterEach(() => {
    setNCtx(undefined);
    (chatSessionStore.markStudioLoadHintSeen as jest.Mock).mockReset();
  });

  it('fires once when a heavy-talent studio loads below its recommended context', () => {
    const {result} = renderHook(() =>
      useStudioLoadHint({
        activeStudio: studioWith(['render_html']),
        isFocused: true,
      }),
    );
    expect(result.current.hintVisible).toBe(true);
    expect(chatSessionStore.markStudioLoadHintSeen).toHaveBeenCalledTimes(1);
  });

  it('does not re-fire for the same studio-load signature on re-render', () => {
    const {result, rerender} = renderHook(
      ({focused}) =>
        useStudioLoadHint({
          activeStudio: studioWith(['render_html']),
          isFocused: focused,
        }),
      {initialProps: {focused: true}},
    );
    expect(result.current.hintVisible).toBe(true);
    act(() => result.current.dismiss());
    rerender({focused: true});
    // Signature already seen → predicate short-circuits; only the first emit.
    expect(chatSessionStore.markStudioLoadHintSeen).toHaveBeenCalledTimes(1);
  });

  it('does not fire when loaded n_ctx meets or exceeds the recommendation', () => {
    setNCtx(4096);
    const {result} = renderHook(() =>
      useStudioLoadHint({
        activeStudio: studioWith(['render_html']),
        isFocused: true,
      }),
    );
    expect(result.current.hintVisible).toBe(false);
    expect(chatSessionStore.markStudioLoadHintSeen).not.toHaveBeenCalled();
  });

  it('does not fire for light talents with no recommendedContextTokens field', () => {
    const {result} = renderHook(() =>
      useStudioLoadHint({
        activeStudio: studioWith(['datetime', 'calculate']),
        isFocused: true,
      }),
    );
    expect(result.current.hintVisible).toBe(false);
    expect(chatSessionStore.markStudioLoadHintSeen).not.toHaveBeenCalled();
  });

  it('does not fire while the chat surface is not focused', () => {
    const {result} = renderHook(() =>
      useStudioLoadHint({
        activeStudio: studioWith(['render_html']),
        isFocused: false,
      }),
    );
    expect(result.current.hintVisible).toBe(false);
    expect(chatSessionStore.markStudioLoadHintSeen).not.toHaveBeenCalled();
  });

  it('does not fire when no studio is active', () => {
    const {result} = renderHook(() =>
      useStudioLoadHint({activeStudio: undefined, isFocused: true}),
    );
    expect(result.current.hintVisible).toBe(false);
    expect(chatSessionStore.markStudioLoadHintSeen).not.toHaveBeenCalled();
  });

  it('does not fire when no model is loaded (n_ctx undefined)', () => {
    setNCtx(undefined);
    const {result} = renderHook(() =>
      useStudioLoadHint({
        activeStudio: studioWith(['render_html']),
        isFocused: true,
      }),
    );
    expect(result.current.hintVisible).toBe(false);
    expect(chatSessionStore.markStudioLoadHintSeen).not.toHaveBeenCalled();
  });

  it('dismiss() clears the hint', () => {
    const {result} = renderHook(() =>
      useStudioLoadHint({
        activeStudio: studioWith(['render_html']),
        isFocused: true,
      }),
    );
    expect(result.current.hintVisible).toBe(true);
    act(() => result.current.dismiss());
    expect(result.current.hintVisible).toBe(false);
  });
});
