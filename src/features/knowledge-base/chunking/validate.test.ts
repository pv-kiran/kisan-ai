// @vitest-environment node
// Every corruption must be rejected. The starting point is real, valid output.
import { Document } from "@langchain/core/documents";
import { describe, expect, it } from "vitest";

import { buildPdf } from "../../../../tests/fixtures/ingestion/pdf-builder";
import { sha256 } from "../ingestion/identity";
import { entry, run } from "../ingestion/test-support";
import { chunkReport } from "./chunk";
import { CHUNK_LIMITS } from "./config";
import type { ChunkMetadata } from "./contracts";
import { chunkIdOf } from "./identity";
import { indexGraphemes } from "./measure";
import { chunked, config, RUNTIME } from "./test-support";
import { validateChunks, type SourceUnit } from "./validate";

const settings = config({ maxSize: 100, overlap: 25 });

async function setup() {
  const words = (tag: string) => Array.from({ length: 8 }, (_, i) => `${tag} rule ${i} applies.`);
  const report = await run({ "a.pdf": buildPdf([{ lines: words("First") }, { lines: words("Second") }]) }, [entry("a.pdf")]);
  const result = chunkReport(report, { config: settings, runtime: RUNTIME });
  const first = report.entries[0]!;
  if (first.status !== "ready") throw new Error(first.status);
  const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
  const units: SourceUnit[] = first.documents.map((document) => ({ document, index: indexGraphemes(document.pageContent, segmenter) }));
  const chunks = chunked(result);
  const validate = (list = chunks, limits = {}) =>
    validateChunks(units, list, { config: settings, fingerprint: result.fingerprint, limits: { ...CHUNK_LIMITS, ...limits } });
  return { units, chunks, validate, fingerprint: result.fingerprint };
}

type Chunk = Document<ChunkMetadata>;
// With the id recomputed, so that the check under test is the one that has to notice.
function edit(chunk: Chunk, change: Partial<ChunkMetadata>, content = chunk.pageContent, rehash = true): Chunk {
  const metadata = { ...chunk.metadata, ...change };
  if (rehash && !("chunkId" in change)) metadata.chunkId = chunkIdOf(metadata);
  return new Document({ pageContent: content, metadata });
}
const lengthsOf = (list: Chunk[]) => list.map((c) => c.metadata.length);
const at = (i: number, change: (c: Chunk) => Chunk) => (list: Chunk[]) => list.map((c, j) => (j === i ? change(c) : c));

it("accepts the real output and reports the covered source", async () => {
  const { units, chunks, validate } = await setup();
  expect(chunks.length).toBeGreaterThan(3);
  const length = units.reduce((n, u) => n + u.document.pageContent.length, 0);
  expect(validate()).toBeGreaterThan(length - 10);
  expect(validate()).toBeLessThanOrEqual(length);
});

describe("rejects", () => {
  it.each<[string, (list: Chunk[]) => Chunk[], string]>([
    ["a moved start", at(1, (c) => edit(c, { startOffset: c.metadata.startOffset + 1 })), "integrity_offsets"],
    ["an end past the unit", at(0, (c) => edit(c, { endOffset: 10_000 })), "integrity_offsets"],
    ["changed content", at(0, (c) => edit(c, {}, `${c.pageContent.slice(0, -1)}!`)), "integrity_offsets"],
    ["a wrong length", at(0, (c) => edit(c, { length: c.metadata.length - 1 })), "integrity_size"],
    ["a wrong overlap", at(1, (c) => edit(c, { overlapPrevious: c.metadata.overlapPrevious + 1 })), "integrity_overlap"],
    ["a wrong index", at(1, (c) => edit(c, { chunkIndex: 7 })), "integrity_offsets"],
    ["swapped chunks", (l) => [l[1]!, l[0]!, ...l.slice(2)], "integrity_offsets"],
    ["a repeated chunk", (l) => [l[0]!, ...l], "integrity_duplicate"],
    ["a dropped last chunk", (l) => l.slice(0, -1), "integrity_coverage"],
    ["no chunks at all", () => [], "integrity_coverage"],
    ["a chunk of no unit", (l) => [...l, edit(l.at(-1)!, { page: 9 })], "integrity_metadata"],
    ["a false unit_end", at(0, (c) => edit(c, { boundary: "unit_end" })), "integrity_boundary_kind"],
    ["a wrong content hash", at(0, (c) => edit(c, { chunkContentSha256: sha256("x") })), "integrity_identity"],
    ["a wrong chunk id", at(0, (c) => edit(c, { chunkId: sha256("x") })), "integrity_identity"],
    ["another fingerprint", at(0, (c) => edit(c, { chunkingFingerprint: sha256("x") })), "integrity_identity"],
    ["another chunker version", at(0, (c) => edit(c, { chunkerVersion: "other" })), "integrity_identity"],
    ["another source version", at(0, (c) => edit(c, { versionId: sha256("x") })), "integrity_metadata"],
    ["another metadata revision", at(0, (c) => edit(c, { metadataSha256: sha256("x") })), "integrity_metadata"],
    ["changed source metadata", at(0, (c) => edit(c, { sourceRef: "synthetic:other" })), "integrity_metadata"],
    ["an unknown field", at(0, (c) => edit(c, { extra: 1 } as Partial<ChunkMetadata>)), "integrity_metadata"],
    ["a reviewed claim", at(0, (c) => edit(c, { reviewStatus: "verified" } as unknown as Partial<ChunkMetadata>)), "integrity_metadata"],
  ])("%s", async (_name, corrupt, code) => {
    const { chunks, validate } = await setup();
    expect(() => validate(corrupt(chunks))).toThrow(code);
  });

  it("a gap that holds text", async () => {
    const { units, chunks, validate } = await setup();
    const [first, second] = chunks;
    const text = units[0]!.document.pageContent;
    const start = first!.metadata.endOffset + 6;
    const content = text.slice(start, second!.metadata.endOffset);
    const moved = edit(second!, { startOffset: start, length: content.length, overlapPrevious: 0 }, content);
    moved.metadata.chunkContentSha256 = sha256(content);
    moved.metadata.chunkId = chunkIdOf(moved.metadata);
    expect(() => validate([first!, moved, ...chunks.slice(2)])).toThrow("integrity_coverage");
  });

  it("a span that is not on a grapheme boundary", async () => {
    const report = await run({ "a.txt": "ab 😀" }, [entry("a.txt", { language: "mixed" })]);
    const result = chunkReport(report, { config: settings, runtime: RUNTIME });
    const document = report.entries[0]!.status === "ready" ? report.entries[0]!.documents[0]! : undefined;
    const units = [{ document: document!, index: indexGraphemes(document!.pageContent, new Intl.Segmenter("en", { granularity: "grapheme" })) }];
    const broken = edit(chunked(result)[0]!, { endOffset: 4, chunkContentSha256: sha256("ab \ud83d") }, "ab \ud83d");
    expect(() => validateChunks(units, [broken], { config: settings, fingerprint: result.fingerprint, limits: CHUNK_LIMITS })).toThrow("integrity_boundary");
  });

  it("a chunk repeated under a new index", async () => {
    const { chunks, validate } = await setup();
    const again = edit(chunks[0]!, { chunkIndex: 1 }, chunks[0]!.pageContent, false);
    expect(() => validate([chunks[0]!, again, ...chunks.slice(2)])).toThrow("integrity_duplicate");
  });

  // Everything about each chunk is right except where it lies: only the order check can notice.
  it.each(["contained in", "not after"])("a span %s the one before", async (kind) => {
    const { units, chunks, validate } = await setup();
    const first = chunks[0]!.metadata;
    const start = kind === "contained in" ? first.startOffset + 6 : first.startOffset;
    const end = kind === "contained in" ? first.endOffset : first.endOffset + 6;
    const content = units[0]!.document.pageContent.slice(start, end);
    const moved = edit(chunks[1]!, { startOffset: start, endOffset: end, chunkContentSha256: sha256(content) }, content);
    expect(() => validate([chunks[0]!, moved, ...chunks.slice(2)])).toThrow("integrity_order");
  });

  // The output is unchanged and correct; the settings it is checked against are stricter.
  it.each([
    ["a span above the UTF-16 ceiling", { utf16Ceiling: 20 }, "integrity_size"],
    ["a correct length above the maximum", { maxSize: 20 }, "integrity_size"],
    ["a correct overlap above the target", { overlap: 0 }, "integrity_overlap"],
  ])("%s", async (_name, stricter, code) => {
    const { units, chunks, fingerprint } = await setup();
    expect(Math.max(...lengthsOf(chunks))).toBeGreaterThan(20);
    expect(chunks.some((c) => c.metadata.overlapPrevious > 0)).toBe(true);
    const expected = { config: { ...settings, ...stricter }, fingerprint, limits: CHUNK_LIMITS };
    expect(() => validateChunks(units, chunks, expected)).toThrow(code);
  });

  it("output above the UTF-16 limit of a document", async () => {
    const { chunks, validate } = await setup();
    expect(() => validate(chunks, { utf16PerDocument: 10 })).toThrow("integrity_size");
  });

  it.each(["blank_line", "line", "whitespace", "grapheme", "unit_end"] as const)(
    "a sentence boundary reported as %s is refused only if the text contradicts it",
    async (forged) => {
      const report = await run({ "a.txt": "One two three. ".repeat(12) }, [entry("a.txt")]);
      const result = chunkReport(report, { config: settings, runtime: RUNTIME });
      const first = chunked(result)[0]!;
      expect(first.metadata.boundary).toBe("sentence");
      const document = report.entries[0]!.status === "ready" ? report.entries[0]!.documents[0]! : undefined;
      const units = [{ document: document!, index: indexGraphemes(document!.pageContent, new Intl.Segmenter("en", { granularity: "grapheme" })) }];
      const list = [edit(first, { boundary: forged }), ...chunked(result).slice(1)];
      const validate = () => validateChunks(units, list, { config: settings, fingerprint: result.fingerprint, limits: CHUNK_LIMITS });
      // A space follows, so "whitespace" and a forced "grapheme" cut cannot be disproved.
      if (forged === "whitespace" || forged === "grapheme") expect(validate).not.toThrow();
      else expect(validate).toThrow("integrity_boundary_kind");
    },
  );

  it("a chunk that starts after its line's indentation", async () => {
    const report = await run({ "a.txt": "head\n    indented words" }, [entry("a.txt")]);
    const result = chunkReport(report, { config: settings, runtime: RUNTIME });
    const document = report.entries[0]!.status === "ready" ? report.entries[0]!.documents[0]! : undefined;
    const text = document!.pageContent;
    const units = [{ document: document!, index: indexGraphemes(text, new Intl.Segmenter("en", { granularity: "grapheme" })) }];
    const whole = chunked(result)[0]!;
    const piece = (index: number, start: number, end: number, boundary: "line" | "unit_end") => {
      const content = text.slice(start, end);
      return edit(whole, { chunkIndex: index, startOffset: start, endOffset: end, length: content.length, overlapPrevious: 0, boundary, chunkContentSha256: sha256(content) }, content);
    };
    const forged = [piece(0, 0, 4, "line"), piece(1, text.indexOf("indented"), text.length, "unit_end")];
    expect(() => validateChunks(units, forged, { config: settings, fingerprint: result.fingerprint, limits: CHUNK_LIMITS })).toThrow("integrity_indentation");
  });

  it("output above a document limit", async () => {
    const { chunks, validate } = await setup();
    expect(() => validate(chunks, { chunksPerDocument: chunks.length - 1 })).toThrow("integrity_size");
    expect(() => validate(chunks, { graphemesPerDocument: 10 })).toThrow("integrity_size");
  });
});
