import { afterEach, describe, expect, it, vi } from "vitest";

import { getGatewayEnv } from "@/config/server-env";
import { GATEWAY_TIMEOUT_MS, listConfiguredModels, listModels } from "@/lib/ai/llm/gateway";

vi.mock("server-only", () => ({}));

const config = { baseUrl: "http://127.0.0.1:4000", apiKey: "sk-synthetic-test-key-0000" };
const responding = (body: string, status = 200) =>
  vi.fn<typeof globalThis.fetch>(async () => new Response(body, { status }));

afterEach(() => vi.unstubAllEnvs());

describe("listModels", () => {
  it("sends the key and returns model ids", async () => {
    const fetch = responding(JSON.stringify({ data: [{ id: "a" }, { id: "b" }] }));

    await expect(listModels({ ...config, fetch })).resolves.toEqual({ ok: true, data: ["a", "b"] });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe("http://127.0.0.1:4000/v1/models");
    expect(init?.headers).toEqual({ authorization: `Bearer ${config.apiKey}` });
    expect(init?.redirect).toBe("error");
  });

  it.each([401, 403])("reports %s as unauthorized without the body", async (status) => {
    const result = await listModels({ ...config, fetch: responding("provider secret", status) });

    expect(result).toEqual({ ok: false, error: "unauthorized", status });
  });

  it("reports the database-free wrong-key response as unauthorized", async () => {
    const body = JSON.stringify({ error: { type: "no_db_connection", message: "No connected db." } });

    await expect(listModels({ ...config, fetch: responding(body, 400) })).resolves.toEqual({
      ok: false,
      error: "unauthorized",
      status: 400,
    });
    await expect(listModels({ ...config, fetch: responding("{}", 400) })).resolves.toEqual({
      ok: false,
      error: "http_error",
      status: 400,
    });
  });

  it("does not treat another kind of 400 as unauthorized", async () => {
    const body = JSON.stringify({ error: { type: "invalid_request_error", message: "bad input" } });

    await expect(listModels({ ...config, fetch: responding(body, 400) })).resolves.toEqual({
      ok: false,
      error: "http_error",
      status: 400,
    });
  });

  it("reports other failures by status only", async () => {
    const result = await listModels({ ...config, fetch: responding("internal detail", 500) });

    expect(result).toEqual({ ok: false, error: "http_error", status: 500 });
  });

  it.each(["not json", "{}", '{"data":[{"name":"x"}]}'])(
    "rejects a malformed response (%#)",
    async (body) => {
      const result = await listModels({ ...config, fetch: responding(body) });

      expect(result).toEqual({ ok: false, error: "invalid_response", status: 200 });
    },
  );

  it("reports a gateway that is down without the error text", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      throw new TypeError("connect ECONNREFUSED 127.0.0.1:4000");
    });

    await expect(listModels({ ...config, fetch })).resolves.toEqual({
      ok: false,
      error: "unreachable",
    });
  });

  it("cancels at the deadline", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

    await expect(listModels({ ...config, fetch, timeoutMs: 50 })).resolves.toEqual({
      ok: false,
      error: "timeout",
    });
    expect(GATEWAY_TIMEOUT_MS).toBe(5_000);
  });
});

describe("gateway configuration", () => {
  const stub = (url: string, key: string) => {
    vi.stubEnv("LITELLM_BASE_URL", url);
    vi.stubEnv("LITELLM_API_KEY", key);
  };

  it("reports missing configuration without calling anything", async () => {
    stub("", "");

    await expect(listConfiguredModels()).resolves.toEqual({ ok: false, error: "not_configured" });
  });

  it.each([config.baseUrl, "http://localhost:4000", "https://gateway.example.com"])(
    "accepts %s",
    (url) => {
      stub(url, config.apiKey);

      expect(getGatewayEnv()).toEqual({ baseUrl: url, apiKey: config.apiKey });
    },
  );

  it.each([
    ["http://gateway.example.com", config.apiKey],
    ["ftp://127.0.0.1", config.apiKey],
    [config.baseUrl, "not-a-key"],
    [config.baseUrl, "sk-short"],
  ])("rejects url %s with key %#", (url, key) => {
    stub(url, key);

    expect(getGatewayEnv()).toBeNull();
  });
});
