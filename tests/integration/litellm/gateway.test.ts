import { describe, expect, it, vi } from "vitest";

import { listConfiguredModels, listModels } from "@/lib/ai/llm/gateway";

import { getTarget } from "./target";

vi.mock("server-only", () => ({}));

const { baseUrl, apiKey } = getTarget();
const wrongKey = "sk-wrong-synthetic-key-000000000000";

const get = (path: string, key?: string) =>
  fetch(new URL(path, baseUrl), {
    headers: key ? { authorization: `Bearer ${key}` } : {},
    signal: AbortSignal.timeout(10_000),
  });

describe("gateway health", () => {
  it.each(["/health/liveliness", "/health/readiness"])("serves %s without a key", async (path) => {
    expect((await get(path)).status).toBe(200);
  });
});

describe("gateway authentication", () => {
  it.each(["/v1/models", "/model/info"])("rejects missing and wrong keys on %s", async (path) => {
    for (const key of [undefined, wrongKey]) {
      const status = (await get(path, key)).status;
      expect(status, key ? "wrong key" : "missing key").toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(500);
    }
  });

  it("reports a wrong key as unauthorized", async () => {
    const result = await listModels({ baseUrl, apiKey: wrongKey });

    expect(result).toMatchObject({ ok: false, error: "unauthorized" });
  });
});

describe("model discovery", () => {
  it("accepts the key and lists an empty registry through the server client", async () => {
    expect((await get("/v1/models", apiKey)).status).toBe(200);
    await expect(listConfiguredModels()).resolves.toEqual({ ok: true, data: [] });
  });
});

describe("disabled surfaces", () => {
  it("does not serve the API schema", async () => {
    expect((await get("/openapi.json")).status).toBe(404);
  });
});
