// @vitest-environment node
// A "prepend" character, such as the Malayalam dot reph, joins the space after it into one
// grapheme. A chunk can then end with that space inside it, with nothing omitted after it.
import { describe, expect, it } from "vitest";

import { entry, run } from "../ingestion/test-support";
import { chunkReport } from "./chunk";
import { CHUNK_LIMITS } from "./config";
import type { Boundary } from "./contracts";
import { chunkIdOf } from "./identity";
import { indexGraphemes } from "./measure";
import { chunked, config, outcomes, RUNTIME } from "./test-support";
import { validateChunks } from "./validate";

const settings = config({ maxSize: 100, overlap: 0 });
const options = { config: settings, runtime: RUNTIME };
const around = (mark: string) => `${"a".repeat(90)}${mark} ${"b".repeat(90)}`;

const MARKS = [
  ["U+0D4E Malayalam dot reph", "\u0D4E"],
  ["U+0600 Arabic number sign", "\u0600"],
  ["U+06DD Arabic end of ayah", "\u06DD"],
] as const;

async function chunkText(text: string) {
  const report = await run({ "a.txt": text }, [entry("a.txt")]);
  const result = chunkReport(report, options);
  const ready = report.entries[0]!;
  const document = ready.status === "ready" ? ready.documents[0]! : undefined;
  return { result, document: document!, chunks: chunked(result) };
}

describe.each(MARKS)("%s before a space", (_name, mark) => {
  it("is one grapheme with that space", () => {
    const clusters = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(`${mark} b`)];
    expect(clusters.map((c) => c.segment)).toEqual([`${mark} `, "b"]);
  });

  it("chunks with exact offsets and content", async () => {
    const { result, document, chunks } = await chunkText(around(mark));
    expect(outcomes(result)).toEqual(["chunked"]);
    expect(chunks.map((c) => c.pageContent)).toEqual([`${"a".repeat(90)}${mark} `, "b".repeat(90)]);
    expect(chunks.map((c) => [c.metadata.startOffset, c.metadata.endOffset])).toEqual([
      [0, 92],
      [92, 182],
    ]);
    expect(chunks[0]!.metadata.boundary).toBe("whitespace");
    for (const chunk of chunks) {
      const { startOffset, endOffset } = chunk.metadata;
      expect(chunk.pageContent).toBe(document.pageContent.slice(startOffset, endOffset));
    }
  });

  it("does not abort the other documents of a run", async () => {
    const report = await run(
      { "a.txt": "Before.", "b.txt": around(mark), "c.txt": "After." },
      [entry("a.txt"), entry("b.txt", { documentId: "doc-b" }), entry("c.txt", { documentId: "doc-c" })],
    );
    expect(outcomes(chunkReport(report, options))).toEqual(["chunked", "chunked", "chunked"]);
  });
});

describe("boundary claims are still checked", () => {
  // The first chunk of `text`, claiming another boundary. The boundary is not part of the ID.
  async function forge(text: string, boundary: Boundary) {
    const { result, document, chunks } = await chunkText(text);
    const first = chunks[0]!;
    const metadata = { ...first.metadata, boundary };
    expect(metadata.chunkId).toBe(chunkIdOf(metadata));
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
    const units = [{ document, index: indexGraphemes(document.pageContent, segmenter) }];
    const list = [{ pageContent: first.pageContent, metadata }, ...chunks.slice(1)];
    return () =>
      validateChunks(units, list, { config: settings, fingerprint: result.fingerprint, limits: CHUNK_LIMITS });
  }

  it.each(["blank_line", "line", "unit_end"] as const)(
    "refuses %s where the chunk ends in a joined space",
    async (boundary) => {
      expect(await forge(around("\u0D4E"), boundary)).toThrow("integrity_boundary_kind");
    },
  );

  // Without a space at its end or after it, a chunk cannot claim one.
  it.each(["whitespace", "sentence", "line", "blank_line", "unit_end"] as const)(
    "refuses %s on a cut inside a word",
    async (boundary) => {
      expect(await forge(`${"a".repeat(150)}\u0D4E`, boundary)).toThrow("integrity_boundary_kind");
    },
  );
});

describe("a sentence that ends in a joined space", () => {
  // U+070F is a prepend character that the sentence segmenter passes over, so "!" still ends
  // the sentence before the space it joins.
  it("chunks, with the sentence boundary accepted", async () => {
    const { result, chunks } = await chunkText(`${"a".repeat(90)}!\u070F ${"B".repeat(90)}`);
    expect(outcomes(result)).toEqual(["chunked"]);
    expect(chunks[0]!.pageContent).toBe(`${"a".repeat(90)}!\u070F `);
    expect(chunks[0]!.metadata.boundary).toBe("sentence");
  });
});
