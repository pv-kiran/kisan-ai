import { describe, expect, it, vi } from "vitest";

import recorded from "../../../../tests/fixtures/gateway.json";
import {
  generateCompletion,
  streamCompletion,
  type GenerationEvent,
  type GenerationOptions,
} from "./generate";
import { createQuotaState } from "./quota";

vi.mock("server-only", () => ({}));

const request = { messages: [{ role: "user" as const, content: "synthetic question" }] };
const open = { rpm: null, tpm: null, rpd: null, tpd: null };
const ANSWER = "നമസ്കാരം किसान hello";

type Reply = (init: RequestInit) => Response | Promise<Response>;

const reply =
  (body: BodyInit, status = 200, headers?: HeadersInit): Reply =>
  () =>
    new Response(body, { status, headers });
const captured = (name: Exclude<keyof typeof recorded, "_source">) =>
  reply(recorded[name].body, recorded[name].status);
const answer = (content: string, finish = "stop", usage?: object): Reply =>
  reply(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }], usage }));
const sse = (...events: (object | string)[]) =>
  events.map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`).join("");
const piece = (content?: string, finish: string | null = null) => ({
  choices: [{ delta: { content }, finish_reason: finish }],
});
const down: Reply = () => Promise.reject(new TypeError("connect ECONNREFUSED"));
const silent: Reply = () => new Promise<Response>(() => {});
// Sends what it is given, then neither continues nor closes.
const stalls =
  (text: string): Reply =>
  () =>
    new Response(
      new ReadableStream({
        start: (controller) => controller.enqueue(new TextEncoder().encode(text)),
      }),
    );

function setup(replies: Reply[], options: GenerationOptions = {}) {
  const models: string[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (_url, init) => {
    models.push(JSON.parse(String(init?.body)).model);
    const next = replies.shift();
    if (!next) throw new Error("unexpected extra request");
    return next(init!);
  });
  const full: GenerationOptions = {
    gateway: { baseUrl: "http://127.0.0.1:4000", apiKey: "sk-synthetic-test-key-0000" },
    quotas: { "kisan-chat": open, "kisan-chat-backup": open },
    state: createQuotaState(),
    fetch,
    ...options,
    settings: { backoffMs: 1, ...options.settings },
  };
  return { fetch, models, options: full };
}

async function collect(options: GenerationOptions) {
  const events: GenerationEvent[] = [];
  for await (const event of streamCompletion(request, options)) events.push(event);
  const text = events.flatMap((e) => (e.type === "delta" ? [e.text] : [])).join("");
  return { text, last: events.at(-1)!, events };
}

const PRIMARY = "kisan-chat";
const BACKUP = "kisan-chat-backup";

describe("successful generation, using replies captured from the gateway", () => {
  it.each(["gemini", "groq"] as const)("completes without reasoning text: %s", async (name) => {
    const { options, models } = setup([captured(`${name}_ok`)]);

    const result = await generateCompletion(request, options);

    expect(result).toMatchObject({
      ok: true,
      content: ANSWER,
      finishReason: "stop",
      usage: { promptTokens: 12, completionTokens: 12, totalTokens: 24 },
      model: { alias: PRIMARY, provider: "gemini", providerModel: "gemini-3.8-flash" },
    });
    expect(JSON.stringify(result)).not.toContain("HIDDEN");
    expect(models).toEqual([PRIMARY]);
  });

  it.each(["gemini", "groq"] as const)("streams without reasoning text: %s", async (name) => {
    const { options } = setup([captured(`${name}_ok_stream`)]);

    const { text, last, events } = await collect(options);

    expect(text).toBe(ANSWER);
    expect(last).toMatchObject({ type: "done", finishReason: "stop", usage: { totalTokens: 24 } });
    expect(JSON.stringify(events)).not.toContain("HIDDEN");
  });

  it("asks for the alias, a token limit and no gateway retries", async () => {
    const { options, fetch } = setup([answer("x")]);
    await generateCompletion(request, options);

    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
      model: PRIMARY,
      messages: request.messages,
      max_tokens: 1024,
      stream: false,
      num_retries: 0,
      disable_fallbacks: true,
    });
  });
});

describe("retry and fallback", () => {
  it("retries a 5xx once, then succeeds", async () => {
    const { options, models } = setup([captured("gemini_500"), answer("x")]);

    await expect(generateCompletion(request, options)).resolves.toMatchObject({ ok: true });
    expect(models).toEqual([PRIMARY, PRIMARY]);
  });

  it("stops after three attempts when both providers fail", async () => {
    const failing = captured("gemini_500");
    const { options, models } = setup([failing, failing, failing, answer("never")]);

    await expect(generateCompletion(request, options)).resolves.toMatchObject({
      ok: false,
      error: "provider_error",
      attempts: [{ alias: PRIMARY }, { alias: PRIMARY }, { alias: BACKUP }],
    });
    expect(models).toHaveLength(3);
  });

  it("waits for a short Retry-After and retries", async () => {
    const limited = reply("{}", 429, { "retry-after": "0.02" });
    const { options, models } = setup([limited, answer("x")]);

    await expect(generateCompletion(request, options)).resolves.toMatchObject({ ok: true });
    expect(models).toEqual([PRIMARY, PRIMARY]);
  });

  it.each([
    ["no Retry-After", reply("{}", 429)],
    ["a long Retry-After", reply("{}", 429, { "retry-after": "30" })],
    ["a daily quota", captured("gemini_429-daily")],
  ])("goes to the backup on 429 with %s and pauses the primary", async (_name, limited) => {
    const { options, models } = setup([limited, answer("x"), answer("y")]);

    await expect(generateCompletion(request, options)).resolves.toMatchObject({
      ok: true,
      model: { alias: BACKUP },
    });
    await generateCompletion(request, options);
    expect(models).toEqual([PRIMARY, BACKUP, BACKUP]);
  });

  it.each([
    [captured("gemini_401"), "unauthorized"],
    [reply('{"error":{"type":"no_db_connection"}}', 400), "unauthorized"],
    [reply("secret provider detail", 400), "invalid_request"],
    [reply("{}", 404), "model_not_found"],
    [reply("not json"), "invalid_response"],
    [reply("{}"), "invalid_response"],
    [answer("", "content_filter"), "content_filtered"],
    [answer("", "length"), "output_limit"],
    [answer(""), "invalid_response"],
  ])("stops without retry or fallback (%#)", async (failure, error) => {
    const { options, models } = setup([failure]);

    const result = await generateCompletion(request, options);

    expect(result).toMatchObject({ ok: false, error });
    expect(JSON.stringify(result)).not.toContain("secret provider detail");
    expect(models).toEqual([PRIMARY]);
  });

  it("retries an unreachable gateway once and does not try the backup", async () => {
    const { options, models } = setup([down, down]);

    await expect(generateCompletion(request, options)).resolves.toMatchObject({
      ok: false,
      error: "unreachable",
    });
    expect(models).toEqual([PRIMARY, PRIMARY]);
  });

  it("goes straight to the backup after a timeout", async () => {
    const { options, models } = setup([silent, answer("x")], { settings: { attemptMs: 20 } });

    await expect(generateCompletion(request, options)).resolves.toMatchObject({ ok: true });
    expect(models).toEqual([PRIMARY, BACKUP]);
  });

  it("sends one request when retry is off and the route has one model", async () => {
    const { options, models } = setup([captured("gemini_500")], {
      retry: false,
      route: [BACKUP],
    });

    await generateCompletion(request, options);
    expect(models).toEqual([BACKUP]);
  });

  it("enforces the overall deadline across attempts", async () => {
    const { options, models } = setup([silent, silent], {
      settings: { attemptMs: 30, overallMs: 45 },
    });

    await expect(generateCompletion(request, options)).resolves.toMatchObject({
      ok: false,
      error: "deadline_exceeded",
    });
    expect(models).toEqual([PRIMARY, BACKUP]);
  });
});

// Google's "high demand" 503, as the gateway passed it on.
describe("an overloaded primary, with the default route", () => {
  const failed = { alias: PRIMARY, outcome: "provider_error", status: 503 };

  it("retries once, then answers from the backup", async () => {
    const busy = captured("gemini_high-demand");
    const { options, models } = setup([busy, busy, captured("groq_ok")]);

    const result = await generateCompletion(request, options);

    expect(result).toMatchObject({ ok: true, content: ANSWER, model: { alias: BACKUP } });
    expect(result.attempts).toMatchObject([failed, failed, { alias: BACKUP, outcome: "ok" }]);
    expect(JSON.stringify(result)).not.toContain("high demand");
    expect(models).toEqual([PRIMARY, PRIMARY, BACKUP]);
  });

  it("does the same for a stream, before any text", async () => {
    const busy = captured("gemini_high-demand_stream");
    const { options, models } = setup([busy, busy, captured("groq_ok_stream")]);

    const { text, last } = await collect(options);

    expect(text).toBe(ANSWER);
    expect(last).toMatchObject({ type: "done", model: { alias: BACKUP } });
    expect(models).toEqual([PRIMARY, PRIMARY, BACKUP]);
  });

  it("sends exactly one request when fallback and retry are off, as in the live test", async () => {
    const { options, models } = setup([captured("gemini_high-demand")], {
      route: [PRIMARY],
      retry: false,
    });

    const result = await generateCompletion(request, options);

    expect(result).toMatchObject({ ok: false, error: "provider_error" });
    expect(result.attempts).toMatchObject([failed]);
    expect(models).toEqual([PRIMARY]);
  });
});

describe("streams", () => {
  it.each(["gemini", "groq"] as const)("reports a broken stream: %s", async (name) => {
    const { options, models } = setup([captured(`${name}_drop_stream`)]);

    const { text, last } = await collect(options);

    expect(text).toBe("നമസ്കാരം ");
    expect(last).toMatchObject({ type: "error", error: "interrupted", partial: true });
    expect(models).toEqual([PRIMARY]);
  });

  it.each([
    ["ends without a finish reason", reply(sse(piece("half")))],
    ["has a malformed event", reply(sse(piece("half"), "{broken"))],
    ["goes silent", stalls(sse(piece("half")))],
  ])("never falls back after text when the stream %s", async (_name, broken) => {
    const { options, models } = setup([broken], { settings: { idleMs: 20 } });

    const { text, last } = await collect(options);

    expect(text).toBe("half");
    expect(last).toMatchObject({ type: "error", error: "interrupted", partial: true });
    expect(models).toEqual([PRIMARY]);
  });

  it.each([
    ["no visible text in time", stalls(sse(piece()))],
    ["a stream that ends empty", reply("")],
  ])("falls back before any text: %s", async (_name, failure) => {
    const { options, models } = setup([failure, reply(sse(piece("ok", "stop")))], {
      settings: { firstContentMs: 20 },
    });

    const { text, last } = await collect(options);

    expect(text).toBe("ok");
    expect(last.type).toBe("done");
    expect(models).toEqual([PRIMARY, BACKUP]);
  });

  it("delivers nothing further once the caller cancels", async () => {
    const controller = new AbortController();
    const { options } = setup([reply(sse(piece("one"), piece("two", "stop")))], {
      signal: controller.signal,
    });
    const events: GenerationEvent[] = [];

    for await (const event of streamCompletion(request, options)) {
      events.push(event);
      controller.abort();
    }

    expect(events).toMatchObject([
      { type: "delta", text: "one" },
      { type: "error", error: "cancelled", partial: true },
    ]);
  });

  it("releases the slot and closes the connection when the caller stops reading", async () => {
    const state = createQuotaState();
    const { options, fetch } = setup([stalls(sse(piece("first")))], {
      state,
      settings: { maxConcurrent: 1 },
    });

    for await (const event of streamCompletion(request, options)) {
      expect(event.type).toBe("delta");
      break;
    }

    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(state.acquire(1)).not.toBeNull();
  });
});

describe("limits and cancellation", () => {
  it.each([
    ["not_configured", { gateway: undefined }],
    ["quota_not_configured", { quotas: {} }],
    ["input_too_large", { settings: { maxInputTokens: 10 } }],
    ["invalid_request", { route: ["gemini/gemini-3.8-pro" as never] }],
  ])("reports %s without calling anything", async (error, override) => {
    vi.stubEnv("LITELLM_API_KEY", "");
    vi.stubEnv("LLM_CHAT_QUOTA", "");
    const { options, fetch } = setup([], override);

    await expect(generateCompletion(request, options)).resolves.toMatchObject({ error });
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("uses the backup when the primary has no quota left, then reports exhaustion", async () => {
    const none = { ...open, rpd: 1 };
    const { options, models } = setup([answer("x")], {
      quotas: { "kisan-chat": none, "kisan-chat-backup": open },
    });
    await expect(generateCompletion(request, options)).resolves.toMatchObject({
      model: { alias: BACKUP },
    });

    options.quotas = { "kisan-chat": none, "kisan-chat-backup": none };
    await expect(generateCompletion(request, options)).resolves.toMatchObject({
      ok: false,
      error: "quota_exceeded",
    });
    expect(models).toEqual([BACKUP]);
  });

  it("rejects a third simultaneous generation", async () => {
    const { options } = setup([silent, silent], { settings: { attemptMs: 30 }, retry: false });
    options.route = [PRIMARY];

    const running = [generateCompletion(request, options), generateCompletion(request, options)];

    await expect(generateCompletion(request, options)).resolves.toMatchObject({ error: "busy" });
    await Promise.all(running);
  });

  it.each([
    ["a pending request", [silent], {}],
    ["the backoff wait", [reply("{}", 500)], { backoffMs: 5_000 }],
  ])("cancels %s without further attempts", async (_name, replies, settings) => {
    const controller = new AbortController();
    const { options, fetch } = setup([...replies], { signal: controller.signal, settings });
    setTimeout(() => controller.abort(), 20);

    await expect(generateCompletion(request, options)).resolves.toMatchObject({
      ok: false,
      error: "cancelled",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
