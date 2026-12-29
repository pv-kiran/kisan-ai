import "server-only";

import { z } from "zod";

// Categories only. Gateway and provider error text is never passed on.
export type LlmError =
  | "invalid_request"
  | "input_too_large"
  | "not_configured"
  | "quota_not_configured"
  | "quota_exceeded"
  | "busy"
  | "cancelled"
  | "deadline_exceeded"
  | "timeout"
  | "unreachable"
  | "unauthorized"
  | "model_not_found"
  | "rate_limited"
  | "provider_error"
  | "content_filtered"
  | "output_limit"
  | "invalid_response"
  | "interrupted";

// stop: fail now. retry: same model once, then backup. retry_only: once, the backup shares the
// cause. fallback: go straight to the backup.
export type NextStep = "stop" | "retry" | "retry_only" | "fallback";

export class AttemptFailure extends Error {
  status?: number; // a number only: safe to show a developer

  constructor(
    readonly code: LlmError,
    readonly next: NextStep = "stop",
    readonly retryAfterMs?: number,
    readonly cooldownMs?: number,
  ) {
    super(code);
  }
}

// Without a database, the gateway answers a wrong key with 400 and this error type.
export const wrongKeySchema = z.object({
  error: z.object({ type: z.literal("no_db_connection") }),
});

const HOUR = 3_600_000;
const DAILY_QUOTA = /per[ _-]?day|\bRPD\b|\bTPD\b/i;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function retryAfter(headers: Headers): number | undefined {
  const value = headers.get("retry-after");
  if (!value) return undefined;
  const ms = /^\d+(\.\d+)?$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) && ms >= 0 ? ms : undefined;
}

export function classify(
  status: number,
  body: string,
  headers: Headers,
  maxRetryAfterMs: number,
): AttemptFailure {
  return Object.assign(categorize(status, body, headers, maxRetryAfterMs), { status });
}

function categorize(
  status: number,
  body: string,
  headers: Headers,
  maxRetryAfterMs: number,
): AttemptFailure {
  if (status === 401 || status === 403) return new AttemptFailure("unauthorized");
  if (status === 400 && wrongKeySchema.safeParse(parseJson(body)).success) {
    return new AttemptFailure("unauthorized");
  }
  if (status === 404) return new AttemptFailure("model_not_found");
  if (status === 408) return new AttemptFailure("timeout", "fallback");
  if (status === 429) {
    const wait = retryAfter(headers);
    if (DAILY_QUOTA.test(body)) {
      return new AttemptFailure("quota_exceeded", "fallback", wait, Math.max(wait ?? 0, HOUR));
    }
    return wait !== undefined && wait <= maxRetryAfterMs
      ? new AttemptFailure("rate_limited", "retry", wait)
      : new AttemptFailure("rate_limited", "fallback", wait, wait ?? 60_000);
  }
  if (status >= 500) return new AttemptFailure("provider_error", "retry");
  return new AttemptFailure("invalid_request");
}
