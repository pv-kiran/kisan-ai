import "server-only";

import { getGatewayEnv, getQuota } from "@/config/server-env";

import { abortable, attempt, type AttemptResult, type FinishReason, type Usage } from "./attempt";
import { AttemptFailure, type LlmError } from "./errors";
import { sharedQuotaState, type Quota, type QuotaState } from "./quota";
import {
  estimateInputTokens,
  generationRequestSchema,
  type GenerationRequest,
} from "./request";
import { DEFAULT_ROUTE, DEFAULT_SETTINGS, MODELS, type ModelAlias, type Settings } from "./settings";

// status is the gateway's HTTP status for a refused request; ms is how long the attempt took.
export type AttemptRecord = {
  alias: ModelAlias;
  outcome: "ok" | LlmError;
  status?: number;
  ms: number;
};
export type ModelInfo = {
  alias: ModelAlias;
  provider: string;
  providerModel: string;
  reportedModel?: string;
};
export type GenerationEvent =
  | { type: "delta"; text: string }
  | {
      type: "done";
      finishReason: FinishReason;
      usage?: Usage;
      model: ModelInfo;
      attempts: AttemptRecord[];
    }
  // partial: the caller already received some text, which is incomplete.
  | {
      type: "error";
      error: LlmError;
      partial: boolean;
      retryAfterMs?: number;
      attempts: AttemptRecord[];
    };

export type GenerationOptions = {
  signal?: AbortSignal;
  // One model, or primary then backup.
  route?: readonly ModelAlias[];
  // false disables the retry, so one request means one provider request.
  retry?: boolean;
  settings?: Partial<Settings>;
  quotas?: Partial<Record<ModelAlias, Quota>>;
  state?: QuotaState;
  gateway?: { baseUrl: string; apiKey: string };
  fetch?: typeof globalThis.fetch;
};

// Never throws. Ends with exactly one "done" or "error" event.
async function* run(
  input: GenerationRequest,
  stream: boolean,
  options: GenerationOptions,
): AsyncGenerator<GenerationEvent> {
  const attempts: AttemptRecord[] = [];
  let partial = false;
  const failed = (error: LlmError, retryAfterMs?: number): GenerationEvent => ({
    type: "error",
    error,
    partial,
    retryAfterMs,
    attempts,
  });

  const settings = { ...DEFAULT_SETTINGS, ...options.settings };
  const route = (options.route ?? DEFAULT_ROUTE).slice(0, 2);
  const state = options.state ?? sharedQuotaState;
  const parsed = generationRequestSchema.safeParse(input);
  if (!parsed.success || !route.length || !route.every((alias) => Object.hasOwn(MODELS, alias))) {
    return yield failed("invalid_request");
  }
  const gateway = options.gateway ?? getGatewayEnv();
  if (!gateway) return yield failed("not_configured");
  const quotas = route.map((alias) => options.quotas?.[alias] ?? getQuota(MODELS[alias].quotaEnv));
  if (quotas.some((quota) => !quota)) return yield failed("quota_not_configured");
  const inputTokens = estimateInputTokens(parsed.data);
  if (inputTokens > settings.maxInputTokens) return yield failed("input_too_large");

  const release = state.acquire(settings.maxConcurrent);
  if (!release) return yield failed("busy");

  const overall = new AbortController();
  const timer = setTimeout(() => {
    overall.abort();
    release(); // even if the caller has stopped reading
  }, settings.overallMs);
  const signal = options.signal
    ? AbortSignal.any([options.signal, overall.signal])
    : overall.signal;
  const stopped = () => (options.signal?.aborted ? "cancelled" : "deadline_exceeded");

  try {
    let index = 0;
    let retried = false;
    let last: AttemptFailure | undefined;

    while (index < route.length) {
      if (signal.aborted) return yield failed(stopped());
      const alias = route[index]!;
      const reservation = state.reserve(
        alias,
        quotas[index]!,
        inputTokens + settings.maxOutputTokens,
      );
      if (!reservation.ok) {
        last = new AttemptFailure("quota_exceeded", "fallback", reservation.retryAfterMs);
        index += 1;
        continue;
      }

      const startedAt = performance.now();
      const elapsed = () => Math.round(performance.now() - startedAt);
      try {
        const pieces = attempt({
          ...gateway,
          alias,
          request: parsed.data,
          stream,
          settings,
          signal,
          fetch: options.fetch ?? globalThis.fetch,
        });
        let result: AttemptResult;
        try {
          for (;;) {
            const next = await pieces.next();
            if (next.done) {
              result = next.value;
              break;
            }
            partial = true;
            yield { type: "delta", text: next.value };
          }
        } finally {
          await pieces.return(undefined as never);
        }
        if (result.usage) reservation.settle(result.usage.totalTokens);
        attempts.push({ alias, outcome: "ok", ms: elapsed() });
        const { provider, providerModel } = MODELS[alias];
        return yield {
          type: "done",
          finishReason: result.finishReason,
          usage: result.usage,
          model: { alias, provider, providerModel, reportedModel: result.reportedModel },
          attempts,
        };
      } catch (error) {
        const failure =
          error instanceof AttemptFailure ? error : new AttemptFailure("invalid_response");
        const code = signal.aborted ? stopped() : failure.code;
        attempts.push({ alias, outcome: code, status: failure.status, ms: elapsed() });
        if (failure.cooldownMs) state.cooldown(alias, failure.cooldownMs);
        // After visible text there is no second chance.
        if (partial) return yield failed(signal.aborted ? code : "interrupted");
        if (signal.aborted || failure.next === "stop") {
          return yield failed(code, failure.retryAfterMs);
        }
        last = failure;

        const retry = failure.next === "retry" || failure.next === "retry_only";
        if (retry && !retried && index === 0 && options.retry !== false) {
          retried = true;
          const delay = Math.max(
            failure.retryAfterMs ?? 0,
            settings.backoffMs * (0.5 + Math.random()),
          );
          let wait: ReturnType<typeof setTimeout> | undefined;
          try {
            await abortable(new Promise((done) => (wait = setTimeout(done, delay))), signal);
          } catch {
            return yield failed(stopped());
          } finally {
            clearTimeout(wait);
          }
          continue;
        }
        if (failure.next === "retry_only") break;
        index += 1;
      }
    }
    yield failed(last?.code ?? "provider_error", last?.retryAfterMs);
  } finally {
    clearTimeout(timer);
    release();
  }
}

export function streamCompletion(request: GenerationRequest, options: GenerationOptions = {}) {
  return run(request, true, options);
}

export type Completion =
  | ({ ok: true; content: string } & Omit<Extract<GenerationEvent, { type: "done" }>, "type">)
  | ({ ok: false } & Omit<Extract<GenerationEvent, { type: "error" }>, "type" | "partial">);

export async function generateCompletion(
  request: GenerationRequest,
  options: GenerationOptions = {},
): Promise<Completion> {
  let content = "";
  for await (const event of run(request, false, options)) {
    if (event.type === "delta") {
      content += event.text;
    } else if (event.type === "done") {
      const { finishReason, usage, model, attempts } = event;
      return { ok: true, content, finishReason, usage, model, attempts };
    } else {
      const { error, retryAfterMs, attempts } = event;
      return { ok: false, error, retryAfterMs, attempts };
    }
  }
  return { ok: false, error: "invalid_response", attempts: [] };
}
