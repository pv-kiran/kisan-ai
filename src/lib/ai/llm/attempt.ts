import "server-only";

import { z } from "zod";

import { AttemptFailure, classify } from "./errors";
import type { GenerationRequest } from "./request";
import type { ModelAlias, Settings } from "./settings";
import { readEvents } from "./sse";

export type Usage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  reasoningTokens?: number;
};
export type FinishReason = "stop" | "length" | "content_filter" | "other";
export type AttemptResult = {
  finishReason: FinishReason;
  usage?: Usage;
  reportedModel?: string;
};

const count = z.number().int().nonnegative();
const usageSchema = z.object({
  prompt_tokens: count,
  completion_tokens: count,
  total_tokens: count,
  completion_tokens_details: z.object({ reasoning_tokens: count.nullish() }).nullish(),
});
// Unknown fields are dropped, so reasoning text never gets further than this.
const completionSchema = z.object({
  model: z.string().nullish(),
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().nullish() }),
        finish_reason: z.string().nullish(),
      }),
    )
    .min(1),
  usage: usageSchema.nullish(),
});
const chunkSchema = z.object({
  model: z.string().nullish(),
  choices: z.array(
    z.object({
      delta: z.object({ content: z.string().nullish() }).nullish(),
      finish_reason: z.string().nullish(),
    }),
  ),
  usage: usageSchema.nullish(),
});
const streamErrorSchema = z.object({
  error: z.object({ code: z.union([z.string(), z.number()]).nullish(), message: z.string() }),
});

const toUsage = (usage: z.infer<typeof usageSchema>): Usage => ({
  promptTokens: usage.prompt_tokens,
  completionTokens: usage.completion_tokens,
  totalTokens: usage.total_tokens,
  reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? undefined,
});
const toFinishReason = (reason: string): FinishReason =>
  reason === "stop" || reason === "length" || reason === "content_filter" ? reason : "other";

// A finished answer with no visible text is a failure.
function requireText(hasText: boolean, finishReason: FinishReason) {
  if (hasText) return;
  if (finishReason === "content_filter") throw new AttemptFailure("content_filtered");
  if (finishReason === "length") throw new AttemptFailure("output_limit");
  throw new AttemptFailure("invalid_response");
}

// Settles with the promise, or rejects as soon as the signal aborts.
export function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    void promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export type AttemptInput = {
  baseUrl: string;
  apiKey: string;
  alias: ModelAlias;
  request: GenerationRequest;
  stream: boolean;
  settings: Settings;
  signal: AbortSignal; // caller cancellation and the overall deadline
  fetch: typeof globalThis.fetch;
};

// One HTTP request to the gateway. Yields visible text; throws AttemptFailure.
export async function* attempt(input: AttemptInput): AsyncGenerator<string, AttemptResult> {
  const { settings, stream } = input;
  const own = new AbortController();
  const signal = AbortSignal.any([input.signal, own.signal]);
  const expire = (ms: number) => setTimeout(() => own.abort(), ms);
  // For a stream this covers the wait for visible text; otherwise the whole attempt.
  let deadline: ReturnType<typeof setTimeout> | undefined = expire(
    stream ? settings.firstContentMs : settings.attemptMs,
  );
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

  try {
    const response = await abortable(
      input.fetch(new URL("/v1/chat/completions", input.baseUrl), {
        method: "POST",
        headers: {
          authorization: `Bearer ${input.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: input.alias,
          messages: input.request.messages,
          max_tokens: settings.maxOutputTokens,
          stream,
          ...(stream && { stream_options: { include_usage: true } }),
          // The app owns retries and fallback.
          num_retries: 0,
          disable_fallbacks: true,
        }),
        cache: "no-store",
        redirect: "error",
        signal,
      }),
      signal,
    );

    if (!response.ok) {
      const body = await abortable(response.text(), signal);
      throw classify(response.status, body, response.headers, settings.maxRetryAfterMs);
    }

    if (!stream) {
      const body = await abortable(response.text(), signal);
      const parsed = completionSchema.safeParse(JSON.parse(body));
      const choice = parsed.success ? parsed.data.choices[0] : undefined;
      if (!parsed.success || !choice?.finish_reason) {
        throw new AttemptFailure("invalid_response");
      }
      const finishReason = toFinishReason(choice.finish_reason);
      const content = choice.message.content ?? "";
      requireText(content !== "", finishReason);
      yield content;
      return {
        finishReason,
        usage: parsed.data.usage ? toUsage(parsed.data.usage) : undefined,
        reportedModel: parsed.data.model ?? undefined,
      };
    }

    if (!response.body) throw new AttemptFailure("invalid_response");
    reader = response.body.getReader();
    const source = reader;
    let hasText = false;
    let finishReason: FinishReason | undefined;
    let usage: Usage | undefined;
    let reportedModel: string | undefined;

    const read = async () => {
      // The silence timer runs only while waiting, not while the caller handles a piece.
      const idle = hasText ? expire(settings.idleMs) : undefined;
      try {
        return await abortable(source.read(), signal);
      } finally {
        clearTimeout(idle);
      }
    };

    try {
      for await (const data of readEvents(read)) {
        signal.throwIfAborted(); // events already received are not delivered after a cancel
        if (data === "[DONE]") break;
        const json: unknown = JSON.parse(data);
        const failed = streamErrorSchema.safeParse(json);
        if (failed.success) {
          const { code, message } = failed.data.error;
          throw classify(Number(code) || 500, message, new Headers(), settings.maxRetryAfterMs);
        }
        const chunk = chunkSchema.parse(json);
        reportedModel = chunk.model ?? reportedModel;
        if (chunk.usage) usage = toUsage(chunk.usage);
        const choice = chunk.choices[0];
        if (choice?.finish_reason) finishReason = toFinishReason(choice.finish_reason);
        const text = choice?.delta?.content;
        if (text) {
          hasText = true;
          clearTimeout(deadline);
          deadline = undefined;
          yield text;
        }
      }
    } catch (error) {
      // Once the model has said why it stopped, a broken tail only loses the usage report.
      if (!finishReason) throw error;
    }

    if (!finishReason) throw new AttemptFailure("interrupted", "fallback");
    requireText(hasText, finishReason);
    return { finishReason, usage, reportedModel };
  } catch (error) {
    if (error instanceof AttemptFailure) throw error;
    if (input.signal.aborted) throw new AttemptFailure("cancelled");
    if (own.signal.aborted) throw new AttemptFailure("timeout", "fallback");
    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      throw new AttemptFailure("invalid_response");
    }
    // The connection to the gateway failed or broke.
    throw new AttemptFailure("unreachable", "retry_only");
  } finally {
    clearTimeout(deadline);
    void reader?.cancel().catch(() => {});
    own.abort(); // closes the connection when the caller stops early
  }
}
