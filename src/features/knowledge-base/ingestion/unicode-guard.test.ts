// @vitest-environment node
// The combining-mark guard. All inputs are small and synthetic.
import { createHash } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { buildPdf } from "../../../../tests/fixtures/ingestion/pdf-builder";
import { documentsForChunking } from "./ingest";
import { LIMITS } from "./limits";
import { hasExcessiveMarks, normalizeText } from "./normalize";
import { entry, run } from "./test-support";

afterEach(() => vi.restoreAllMocks());

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const LIMIT = LIMITS.combiningMarkRun;
const ACUTE = "\u0301";
const BELOW = "\u0316";
// Alternating classes are the shape that makes canonical ordering expensive.
const alternating = (length: number) => (ACUTE + BELOW).repeat(length).slice(0, length);

describe("ordinary text", () => {
  it.each([
    ["English with accents", "Re\u0301sume\u0301 of nai\u0308ve farmers: \u20b96,000"],
    ["stacked accents", `a${ACUTE}\u0302\u0303${BELOW}`],
    ["Malayalam", "\u0d15\u0d43\u0d37\u0d3f \u0d38\u0d39\u0d3e\u0d2f\u0d02 \u0d05\u0d35\u0d7b\u200d"],
    ["Hindi", "\u0915\u093f\u0938\u093e\u0928\u094b\u0902 \u0915\u094d\u200d\u0937 \u0915\u094d\u200c\u0937"],
    ["mixed", "PM-KISAN \u0d2a\u0d26\u0d4d\u0d27\u0d24\u0d3f for \u0915\u093f\u0938\u093e\u0928"],
  ])("accepts %s, keeps joiners and stays idempotent", (_name, text) => {
    const once = normalizeText(text);
    expect(once).toMatchObject({ excessiveMarks: false, text: text.normalize("NFC") });
    if (!once.excessiveMarks) expect(normalizeText(once.text)).toEqual(once);
  });
});

describe("the limit", () => {
  it("is 64 marks in a row", () => {
    expect(LIMIT).toBe(64);
    expect(hasExcessiveMarks(`a${alternating(LIMIT)}`)).toBe(false);
    expect(hasExcessiveMarks(`a${alternating(LIMIT + 1)}`)).toBe(true);
  });

  it("counts every mark category, including astral and combining grapheme joiner", () => {
    for (const mark of ["\u0301", "\u093e", "\u20dd", "\u{1d165}", "\u034f"]) {
      expect(hasExcessiveMarks(`a${mark.repeat(LIMIT + 1)}`)).toBe(true);
    }
  });

  it("starts again after any other character", () => {
    const spread = `a${alternating(LIMIT)}`.repeat(200);
    expect(normalizeText(spread)).toMatchObject({ excessiveMarks: false });
    const joined = `a${alternating(LIMIT)}\u200d${alternating(LIMIT)}`;
    expect(hasExcessiveMarks(joined)).toBe(false);
  });

  it("sees a run that removing a control character would join", () => {
    const input = `a${alternating(40)}\u0007${alternating(40)}`;
    expect(normalizeText(input)).toEqual({ excessiveMarks: true });
  });

  it("never calls NFC on rejected text", () => {
    const normalize = vi.spyOn(String.prototype, "normalize");
    expect(normalizeText(`a${alternating(20_000)}`)).toEqual({ excessiveMarks: true });
    expect(normalize).not.toHaveBeenCalled();
  });
});

describe("every ingestion path", () => {
  const long = `a${alternating(LIMIT + 1)}`;
  const faq = (answer: string) =>
    JSON.stringify({ schemaVersion: 1, kind: "faq", items: [{ id: "q", question: "Q", answer }] });

  it.each([
    ["a.txt", long],
    ["a.json", faq(long)],
    ["a.html", `<p>${long}</p>`],
    ["a.pdf", buildPdf([{ unicodeLines: [long] }])],
  ])("holds %s for review without rewriting it", async (file, content) => {
    const report = await run({ [file]: content }, [entry(file, { language: "mixed" })]);
    const result = report.entries[0]!; // one entry
    expect(result).toMatchObject({ status: "review_required" });
    if (result.status !== "review_required") return;
    expect(result.reasons).toContain("excessive_combining_marks");
    expect(result.documents).toEqual([]);
    expect(documentsForChunking(report)).toEqual([]);
    // The raw text is still counted in full: nothing was cut or removed.
    expect(result.units[0]!.codePoints).toBeGreaterThan(LIMIT + 1);
    if (file === "a.txt") {
      expect(result.units[0]!.sha256).toBe(sha(long));
      expect(result.contentSha256).toBe(sha(JSON.stringify([long])));
    }
  });

  it("holds the whole entry when one PDF page is affected", async () => {
    const pdf = buildPdf([{ lines: ["Good page."] }, { unicodeLines: [long] }]);
    const report = await run({ "a.pdf": pdf }, [entry("a.pdf", { language: "mixed" })]);
    const result = report.entries[0]!;
    if (result.status !== "review_required") throw new Error(result.status);
    expect(result.units.map((unit) => unit.notes)).toEqual([[], ["excessive_combining_marks"]]);
    expect(result.documents.map((d) => d.metadata.page)).toEqual([1]);
    expect(documentsForChunking(report)).toEqual([]);
  });
});
