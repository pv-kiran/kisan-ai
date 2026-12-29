import { describe, expect, it, vi } from "vitest";

import { createQuotaState, parseQuota } from "./quota";
import { estimateInputTokens, generationRequestSchema } from "./request";

vi.mock("server-only", () => ({}));

const open = { rpm: null, tpm: null, rpd: null, tpd: null };

describe("parseQuota", () => {
  it("reads all four limits", () => {
    expect(parseQuota("rpm=10, tpm=8000,rpd=100,tpd=none")).toEqual({
      rpm: 10,
      tpm: 8000,
      rpd: 100,
      tpd: null,
    });
  });

  it.each([undefined, "", "rpm=10", "rpm=10,tpm=1,rpd=1,tpd=", "rpm=0,tpm=1,rpd=1,tpd=1"])(
    "rejects %s",
    (text) => expect(parseQuota(text)).toBeNull(),
  );
});

describe("quota state", () => {
  let time = 0;
  const state = () => createQuotaState(() => time);

  it("stays below the request limit and frees it after a minute", () => {
    const quota = state();
    const limits = { ...open, rpm: 5 };

    for (let i = 0; i < 4; i += 1) expect(quota.reserve("kisan-chat", limits, 1).ok).toBe(true);
    expect(quota.reserve("kisan-chat", limits, 1)).toEqual({ ok: false, retryAfterMs: 60_000 });
    expect(quota.reserve("kisan-chat-backup", limits, 1).ok).toBe(true);
    time += 60_000;
    expect(quota.reserve("kisan-chat", limits, 1).ok).toBe(true);
  });

  it("counts reserved tokens until usage is reported", () => {
    const quota = state();
    const limits = { ...open, tpm: 1_000 };
    const first = quota.reserve("kisan-chat", limits, 700);

    expect(quota.reserve("kisan-chat", limits, 200).ok).toBe(false);
    if (first.ok) first.settle(100);
    expect(quota.reserve("kisan-chat", limits, 600).ok).toBe(true);
  });

  it.each([{ rpd: 2 }, { tpd: 15 }])("applies the daily limit %o", (limit) => {
    const quota = state();
    expect(quota.reserve("kisan-chat", { ...open, ...limit }, 10).ok).toBe(true);
    time += 3_600_000;
    expect(quota.reserve("kisan-chat", { ...open, ...limit }, 10)).toEqual({
      ok: false,
      retryAfterMs: 23 * 3_600_000,
    });
  });

  it("blocks a cooling model and limits concurrent generations", () => {
    const quota = state();
    quota.cooldown("kisan-chat", 5_000);
    expect(quota.reserve("kisan-chat", open, 1)).toEqual({ ok: false, retryAfterMs: 5_000 });

    const release = quota.acquire(2);
    expect(quota.acquire(2)).not.toBeNull();
    expect(quota.acquire(2)).toBeNull();
    release?.();
    release?.(); // a second release must not free another slot
    expect(quota.acquire(2)).not.toBeNull();
    expect(quota.acquire(2)).toBeNull();
  });
});

describe("requests", () => {
  const ask = (content: string) => ({ messages: [{ role: "user" as const, content }] });

  it("estimates Malayalam and Hindi higher than English of the same length", () => {
    expect(estimateInputTokens(ask("a".repeat(300)))).toBe(204);
    expect(estimateInputTokens(ask("क".repeat(300)))).toBe(554);
  });

  it.each([
    { messages: [] },
    { messages: [{ role: "system", content: "no user turn" }] },
    { messages: [{ role: "tool", content: "x" }] },
    { messages: [{ role: "user", content: "" }] },
    { messages: [{ role: "user", content: "x" }], model: "gemini/gemini-3.8-pro" },
  ])("rejects %o", (request) => {
    expect(generationRequestSchema.safeParse(request).success).toBe(false);
  });
});
