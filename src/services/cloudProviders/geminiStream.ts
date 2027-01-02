/**
 * Streaming for Gemini connections. The chat's remote support speaks the
 * OpenAI format, which Gemini's native address does not.
 */
import {openEventStream} from '../../api/eventStream';
import type {SSEEvent} from '../../api/eventStream';
import type {
  CompletionResult,
  CompletionStreamData,
} from '../../utils/completionTypes';
import {CloudRequestError, redactSecrets} from './routingPolicy';

export interface GeminiRequest {
  baseUrl: string;
  apiKey?: string;
  model: string;
  messages: any[];
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  headers?: Record<string, string>;
  /** Longest wait for the response to start, and between chunks. */
  timeoutMs: number;
}

const DATA_URI = /^data:([^;,]+);base64,(.*)$/s;

const partsOf = (content: any): any[] => {
  const parts =
    typeof content === 'string'
      ? [{type: 'text', text: content}]
      : (content ?? []);
  return parts.flatMap((part: any): any[] => {
    if (part.type === 'image_url') {
      const match = DATA_URI.exec(part.image_url?.url ?? '');
      if (!match) {
        throw new CloudRequestError(
          'This image could not be prepared for Gemini.',
          400,
        );
      }
      return [{inlineData: {mimeType: match[1], data: match[2]}}];
    }
    return part.text ? [{text: part.text}] : [];
  });
};

export const buildGeminiBody = (request: GeminiRequest) => {
  const system = request.messages
    .filter(m => m.role === 'system')
    .flatMap(m => partsOf(m.content));
  // Turns must alternate, so neighbours with one role are joined.
  const contents: {role: string; parts: any[]}[] = [];
  for (const message of request.messages) {
    if (message.role === 'system') {
      continue;
    }
    const role = message.role === 'assistant' ? 'model' : 'user';
    const parts = partsOf(message.content);
    if (!parts.length) {
      continue;
    }
    const last = contents[contents.length - 1];
    if (last?.role === role) {
      last.parts.push(...parts);
    } else {
      contents.push({role, parts});
    }
  }
  return {
    systemInstruction: system.length ? {parts: system} : undefined,
    contents,
    generationConfig: {
      temperature: request.temperature,
      maxOutputTokens: request.maxTokens ?? 2048,
      stopSequences: request.stop?.filter(s => s.trim()).slice(0, 5),
    },
  };
};

export const streamGemini = (
  request: GeminiRequest,
  signal?: AbortSignal,
  onToken?: (data: CompletionStreamData) => void,
): Promise<CompletionResult> =>
  new Promise((resolve, reject) => {
    const body = buildGeminiBody(request);
    const headers: Record<string, string> = {
      ...request.headers,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    };
    if (request.apiKey) {
      headers['x-goog-api-key'] = request.apiKey;
    }
    let content = '';
    let inputTokens: number | undefined;
    let outputTokens: number | undefined;
    let hitLimit = false;
    let finished = false;
    let blocked = false;
    let idle: ReturnType<typeof setTimeout> | undefined;

    const result = (interrupted: boolean): CompletionResult => ({
      text: content,
      content,
      tokens_evaluated: inputTokens,
      tokens_predicted: outputTokens,
      ...(interrupted
        ? {interrupted: true}
        : hitLimit
          ? {stopped_limit: 1}
          : {stopped_eos: true}),
    });

    const read = (events: Iterable<SSEEvent>) => {
      for (const event of events) {
        if (event === 'done') {
          continue;
        }
        const data: any = event;
        blocked ||= !!data.promptFeedback?.blockReason;
        const text = (data.candidates?.[0]?.content?.parts ?? [])
          .filter((p: any) => !p.thought)
          .map((p: any) => p.text ?? '')
          .join('');
        inputTokens = data.usageMetadata?.promptTokenCount ?? inputTokens;
        outputTokens = data.usageMetadata?.candidatesTokenCount ?? outputTokens;
        const reason = data.candidates?.[0]?.finishReason;
        if (reason) {
          finished = true;
          hitLimit = reason === 'MAX_TOKENS';
          blocked ||= /SAFETY|BLOCKLIST|PROHIBITED|SPII|RECITATION/.test(
            reason,
          );
        }
        if (text) {
          content += text;
          onToken?.({token: text, content});
        }
      }
    };

    const stopIdle = () => idle && clearTimeout(idle);
    const fail = (error: Error) => {
      stopIdle();
      reject(error);
    };
    const armIdle = () => {
      stopIdle();
      idle = setTimeout(() => {
        stream.close();
        fail(new CloudRequestError('Gemini request timed out.', 408));
      }, request.timeoutMs);
    };

    const base = request.baseUrl.replace(/\/+$/, '');
    const stream = openEventStream(
      `${base}/models/${encodeURIComponent(request.model)}:streamGenerateContent?alt=sse`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        connectTimeoutMs: request.timeoutMs,
        signal,
      },
      {
        onOpen: armIdle,
        onEvents: events => {
          armIdle();
          read(events);
        },
        onLoad: flushed => {
          stopIdle();
          read(flushed);
          if (!content && blocked) {
            // Not retried elsewhere: a refusal is not an outage.
            reject(new CloudRequestError('Gemini blocked this request.', 400));
          } else if (!content && !finished) {
            reject(new CloudRequestError('Gemini sent an empty reply.', 502));
          } else {
            resolve(result(false));
          }
        },
        onHttpError: (status, text) => {
          let message = '';
          try {
            const parsed = JSON.parse(text);
            message = parsed?.error?.message ?? parsed?.[0]?.error?.message;
          } catch {}
          fail(
            new CloudRequestError(
              redactSecrets(message || `HTTP ${status}`, request.apiKey),
              status,
            ),
          );
        },
        onNetworkError: () => fail(new Error('Network error')),
        onConnectTimeout: () =>
          fail(new CloudRequestError('Gemini request timed out.', 408)),
        onAbort: () => {
          stopIdle();
          resolve(result(true));
        },
      },
    );
  });
