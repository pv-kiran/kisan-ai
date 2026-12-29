import "server-only";

import { z } from "zod";

import { getGatewayEnv } from "@/config/server-env";

export const GATEWAY_TIMEOUT_MS = 5_000;

export type GatewayFailure =
  | "not_configured"
  | "unreachable"
  | "timeout"
  | "unauthorized"
  | "http_error"
  | "invalid_response";

// Carries a category and status only, never provider or gateway error text.
export type GatewayResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: GatewayFailure; status?: number };

const modelListSchema = z.object({ data: z.array(z.object({ id: z.string() })) });
// Without a database, the gateway answers a wrong key with 400 and this error type.
const wrongKeySchema = z.object({ error: z.object({ type: z.literal("no_db_connection") }) });

type Options = {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
};

export async function listModels({
  baseUrl,
  apiKey,
  timeoutMs = GATEWAY_TIMEOUT_MS,
  fetch = globalThis.fetch,
}: Options): Promise<GatewayResult<string[]>> {
  // One deadline for the response and its body.
  const signal = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetch(new URL("/v1/models", baseUrl), {
      headers: { authorization: `Bearer ${apiKey}` },
      cache: "no-store",
      // Never follow a redirect with the key attached.
      redirect: "error",
      signal,
    });
  } catch {
    return { ok: false, error: signal.aborted ? "timeout" : "unreachable" };
  }

  const { status } = response;
  if (status === 401 || status === 403 || (status === 400 && (await isWrongKey(response)))) {
    return { ok: false, error: "unauthorized", status };
  }
  if (!response.ok) return { ok: false, error: "http_error", status };

  try {
    const parsed = modelListSchema.safeParse(await response.json());
    if (!parsed.success) return { ok: false, error: "invalid_response", status };
    return { ok: true, data: parsed.data.data.map((model) => model.id) };
  } catch {
    return { ok: false, error: signal.aborted ? "timeout" : "invalid_response", status };
  }
}

async function isWrongKey(response: Response): Promise<boolean> {
  try {
    return wrongKeySchema.safeParse(await response.json()).success;
  } catch {
    return false;
  }
}

export async function listConfiguredModels(): Promise<GatewayResult<string[]>> {
  const env = getGatewayEnv();
  return env ? listModels(env) : { ok: false, error: "not_configured" };
}
