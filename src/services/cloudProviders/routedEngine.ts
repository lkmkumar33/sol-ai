/**
 * Connects the connection router to the chat. It wraps the chat's remote
 * engine, so typed chat and voice mode both pass through it. Servers that
 * were not added from an API connection behave exactly as before.
 */
import {Platform, ToastAndroid} from 'react-native';

import {OpenAICompletionEngine} from '../../api/completionEngines';
import {encodeMessagesForRemote} from '../../api/openai';
import type {
  ApiCompletionParams,
  CompletionEngine,
  CompletionResult,
  CompletionStreamData,
} from '../../utils/completionTypes';
import {RemoteModelRequestWithdrawnError} from '../../utils/errors';
import {pickSamplers} from '../../utils/samplerParams';
import {cloudProviderManager} from './CloudProviderManager';
import {chatServerUrlFor} from './chatUrl';
import {modelsOf} from './models';
import {streamGemini} from './geminiStream';
import {CloudRequestError, isRecoverableCloudError} from './routingPolicy';
import type {CloudModelCapabilities, CloudProviderConfig} from './types';

/** How long a model may take to start answering before the next is tried. */
export const FIRST_WORDS_TIMEOUT_MS = 45_000;

export interface ChatTarget {
  serverName: string;
  serverUrl: string;
  modelId: string;
}

export const neededFromModel = (
  params: any,
): (keyof CloudModelCapabilities)[] => {
  const need: (keyof CloudModelCapabilities)[] = [];
  const hasPart = (type: string) =>
    (params.messages ?? []).some(
      (m: any) =>
        Array.isArray(m.content) && m.content.some((p: any) => p.type === type),
    );
  if (hasPart('image_url')) {
    need.push('image');
  }
  if (hasPart('input_audio')) {
    need.push('audioInput');
  }
  if (params.tools?.length) {
    need.push('tools');
  }
  if (params.response_format && params.response_format.type !== 'text') {
    need.push('structuredOutput');
  }
  return need;
};

const notify = (message: string) => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.LONG);
  }
};

const isSameConnection = (c: CloudProviderConfig, target: ChatTarget) =>
  c.name === target.serverName &&
  modelsOf(c).includes(target.modelId) &&
  chatServerUrlFor(c) === target.serverUrl;

/** Wraps the engine only for a server that came from a saved connection. */
export const routeIfConnection = async (
  engine: CompletionEngine,
  target: ChatTarget,
): Promise<CompletionEngine> => {
  const connections = await cloudProviderManager.load();
  return connections.some(c => isSameConnection(c, target))
    ? new RoutedCompletionEngine(engine, target)
    : engine;
};

export class RoutedCompletionEngine implements CompletionEngine {
  private controller: AbortController | null = null;

  constructor(
    private inner: CompletionEngine,
    private target: ChatTarget,
  ) {}

  async completion(
    params: ApiCompletionParams,
    callback?: (data: CompletionStreamData) => void,
  ): Promise<CompletionResult> {
    const controller = new AbortController();
    this.controller = controller;

    const connections = await cloudProviderManager.load();
    const selected = connections.find(c => isSameConnection(c, this.target));
    if (controller.signal.aborted) {
      throw new RemoteModelRequestWithdrawnError();
    }
    if (!selected) {
      return this.inner.completion(params, callback);
    }

    const need = neededFromModel(params);
    const planned = await cloudProviderManager.planChat(selected.id, need);
    // Gemini connections do not support tools or structured output here.
    // The chosen connection answers with the model picked in chat.
    const chosen = planned.map(c =>
      c.id === selected.id ? {...c, model: this.target.modelId} : c,
    );
    const route = chosen.filter(
      (c, i) =>
        i === 0 ||
        c.kind !== 'gemini' ||
        !need.some(n => n === 'tools' || n === 'structuredOutput'),
    );
    const routed = route.length > 1;

    let lastError: unknown;
    for (const connection of route) {
      let streamed = false;
      const started = Date.now();
      try {
        const result = await this.attempt(
          connection,
          connection.id === selected.id,
          params,
          controller.signal,
          routed,
          data => {
            streamed = true;
            callback?.(data);
          },
        );
        // Stopped by the user: not a success or a failure of the provider.
        if (controller.signal.aborted) {
          return result;
        }
        const exact =
          result.tokens_evaluated !== undefined &&
          result.tokens_predicted !== undefined;
        await cloudProviderManager.recordChatResult(
          connection.id,
          Date.now() - started,
          true,
          exact
            ? {
                inputTokens: result.tokens_evaluated,
                outputTokens: result.tokens_predicted,
              }
            : undefined,
        );
        if (connection.id !== selected.id) {
          notify(
            `Sol AI: answered by ${connection.name} (${connection.model})`,
          );
        }
        return result;
      } catch (error) {
        if (controller.signal.aborted) {
          throw error;
        }
        await cloudProviderManager.recordChatResult(
          connection.id,
          Date.now() - started,
          false,
          undefined,
          error,
        );
        lastError = error;
        // Never retry a rejected key, and never restart a half-shown reply.
        if (streamed || !routed || !isRecoverableCloudError(error)) {
          throw error;
        }
      }
    }
    throw new Error(
      `All your configured models failed. ${lastError instanceof Error ? lastError.message : ''}`.trim(),
    );
  }

  private async attempt(
    connection: CloudProviderConfig,
    isSelected: boolean,
    params: ApiCompletionParams,
    signal: AbortSignal,
    routed: boolean,
    onToken: (data: CompletionStreamData) => void,
  ): Promise<CompletionResult> {
    const own = new AbortController();
    let timedOut = false;
    let openai: CompletionEngine | undefined;
    const stop = () => {
      own.abort();
      openai?.stopCompletion();
    };
    signal.addEventListener('abort', stop, {once: true});
    const timer = routed
      ? setTimeout(() => {
          timedOut = true;
          stop();
        }, FIRST_WORDS_TIMEOUT_MS)
      : undefined;
    const seen = (data: CompletionStreamData) => {
      clearTimeout(timer);
      onToken(data);
    };
    const tooSlow = () =>
      new CloudRequestError(`${connection.name} request timed out.`, 408);

    try {
      let result: CompletionResult;
      if (connection.kind === 'gemini') {
        const samplers: any = pickSamplers(params);
        const nPredict = (params as any).n_predict;
        const apiKey = await cloudProviderManager.getApiKey(connection.id);
        const messages = await encodeMessagesForRemote(
          (params.messages ?? []) as any,
        );
        if (signal.aborted) {
          throw new RemoteModelRequestWithdrawnError();
        }
        result = await streamGemini(
          {
            baseUrl: connection.baseUrl,
            apiKey,
            model: connection.model,
            messages,
            temperature: samplers?.temperature ?? connection.temperature,
            maxTokens: nPredict > 0 ? nPredict : connection.maxTokens,
            stop: params.stop,
            headers: connection.headers,
            timeoutMs: FIRST_WORDS_TIMEOUT_MS,
          },
          own.signal,
          seen,
        );
      } else {
        if (isSelected) {
          openai = this.inner;
        } else {
          const apiKey = await cloudProviderManager.getApiKey(connection.id);
          openai = new OpenAICompletionEngine({
            url: chatServerUrlFor(connection),
            remoteModelId: connection.model,
            apiKey,
          } as any);
        }
        if (signal.aborted) {
          throw new RemoteModelRequestWithdrawnError();
        }
        result = await openai.completion(params, seen);
      }
      if (timedOut) {
        throw tooSlow();
      }
      return result;
    } catch (error) {
      throw timedOut ? tooSlow() : error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    }
  }

  async stopCompletion(): Promise<void> {
    this.controller?.abort();
    this.controller = null;
    await this.inner.stopCompletion();
  }
}
