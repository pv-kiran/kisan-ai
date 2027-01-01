// @vitest-environment node
// One maximum-size document each. Correctness only: no timing assertions.
import { describe, expect, it } from "vitest";

import { entry, run } from "../ingestion/test-support";
import { chunkReport } from "./chunk";
import { chunked, config, outcomes, RUNTIME } from "./test-support";

const load = async (unit: string, language: string, settings = config()) => {
  const text = unit.repeat(Math.floor(500_000 / [...unit].length));
  const report = await run({ "a.txt": text }, [entry("a.txt", { language })]);
  return { result: chunkReport(report, { config: settings, runtime: RUNTIME }), text: text.trimEnd() };
};

describe("500,000 code points", () => {
  it.each([
    ["English", "Eligible farmers receive Rs. 6,000 a year. ", "en"],
    ["Malayalam", "അർഹരായ കർഷകർക്ക് വർഷം ₹6,000 ലഭിക്കും. ", "ml"],
    ["Hindi", "पात्र किसानों को हर साल ₹6,000 मिलते हैं। ", "hi"],
    ["unseparated", "a", "mixed"],
  ])("chunks %s text completely", async (_name, unit, language) => {
    const { result, text } = await load(unit, language);
    expect(outcomes(result)).toEqual(["chunked"]);
    const first = result.entries[0]!;
    if (first.status !== "chunked") return;
    expect(first.coveredUtf16).toBe(text.length);
    for (const { pageContent, metadata } of chunked(result)) {
      expect(text.slice(metadata.startOffset, metadata.endOffset)).toBe(pageContent);
      expect(metadata.length).toBeLessThanOrEqual(800);
    }
  });

  it("stops at the chunk limit when small chunks and overlap multiply the work", async () => {
    const { result } = await load("ab ", "mixed", config({ maxSize: 100, overlap: 25 }));
    expect(outcomes(result)).toEqual(["chunk_limit"]);
    expect(chunked(result)).toEqual([]);
  });
});

describe("many records", () => {
  const records = (count: number) =>
    JSON.stringify({
      schemaVersion: 1,
      kind: "faq",
      items: Array.from({ length: count }, (_, i) => ({ id: `${i}`, question: "Q", answer: "A" })),
    });

  it.each([
    [5_000, "chunked"],
    [5_001, "chunk_limit"],
  ])("handles %i one-chunk records: %s", async (count, outcome) => {
    const report = await run({ "a.json": records(count) }, [entry("a.json")]);
    const result = chunkReport(report, { config: config(), runtime: RUNTIME });
    expect(outcomes(result)).toEqual([outcome]);
    expect(chunked(result)).toHaveLength(outcome === "chunked" ? count : 0);
  });
});
