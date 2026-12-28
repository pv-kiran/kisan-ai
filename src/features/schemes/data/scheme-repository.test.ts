import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { listPublishedSchemes, QUERY_TIMEOUT_MS } from "@/features/schemes/data/scheme-repository";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

const row = {
  id: "00000000-0000-4000-8000-000000000001",
  code: "DEMO-ONE",
  name: "Sample (fictional)",
  description: "Invented.",
  jurisdiction: "central",
};

// A real client with a fake network, so the query the repository builds is exercised too.
function clientUsing(fetch: typeof globalThis.fetch) {
  return createClient<Database>("http://supabase.test", "sb_publishable_test", {
    global: { fetch },
  });
}

function clientReturning(body: unknown, status = 200) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(body, { status }));
  return { client: clientUsing(fetch), fetch };
}

afterEach(() => vi.restoreAllMocks());

describe("listPublishedSchemes", () => {
  it("returns rows and asks only for published ones", async () => {
    const { client, fetch } = clientReturning([row]);

    await expect(listPublishedSchemes(client)).resolves.toEqual({
      status: "success",
      schemes: [row],
    });
    const requested = String(fetch.mock.calls[0]?.[0]);
    expect(requested).toContain("status=eq.published");
    expect(requested).toContain("order=name.asc");
  });

  it("returns an empty list", async () => {
    const { client } = clientReturning([]);

    await expect(listPublishedSchemes(client)).resolves.toEqual({ status: "success", schemes: [] });
  });

  it("logs the status and code of a database error, not its text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = clientReturning(
      { code: "42501", message: "internal detail", details: "secret detail" },
      403,
    );

    await expect(listPublishedSchemes(client)).resolves.toEqual({ status: "error" });
    expect(log.mock.calls).toEqual([
      ["Listing schemes failed", { reason: "http", status: 403, code: "42501" }],
    ]);
  });

  it("does not retry a failing request", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, fetch } = clientReturning({ message: "unavailable" }, 503);

    await expect(listPublishedSchemes(client)).resolves.toEqual({ status: "error" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reports a network failure without connection details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      throw new TypeError("connect ECONNREFUSED postgresql://user:password@host");
    });

    await expect(listPublishedSchemes(clientUsing(fetch))).resolves.toEqual({ status: "error" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(log.mock.calls).toEqual([
      ["Listing schemes failed", { reason: "network", status: 0, code: undefined }],
    ]);
  });

  it("cancels the request at the deadline", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let cancelled = false;
    const fetch = vi.fn<typeof globalThis.fetch>(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            cancelled = true;
            reject(init.signal?.reason);
          });
        }),
    );

    await expect(listPublishedSchemes(clientUsing(fetch), { timeoutMs: 50 })).resolves.toEqual({
      status: "error",
    });
    expect(cancelled).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).toContain('"reason":"timeout"');
  });

  it("returns at the deadline even if the request ignores cancellation", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn<typeof globalThis.fetch>(() => new Promise(() => {}));

    await expect(listPublishedSchemes(clientUsing(fetch), { timeoutMs: 50 })).resolves.toEqual({
      status: "error",
    });
  });

  it("uses a five-second deadline by default", () => {
    expect(QUERY_TIMEOUT_MS).toBe(5_000);
  });

  it("rejects rows that do not match the expected shape", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = clientReturning([{ ...row, jurisdiction: "elsewhere" }]);

    await expect(listPublishedSchemes(client)).resolves.toEqual({ status: "error" });
  });
});
