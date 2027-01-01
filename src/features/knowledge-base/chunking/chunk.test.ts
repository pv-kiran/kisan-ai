// @vitest-environment node
import path from "node:path";

import { Document } from "@langchain/core/documents";
import { describe, expect, it } from "vitest";

import { buildPdf } from "../../../../tests/fixtures/ingestion/pdf-builder";
import { metadataSchema, type IngestReport } from "../ingestion/contracts";
import { sha256 } from "../ingestion/identity";
import { ingest } from "../ingestion/ingest";
import { entry, run } from "../ingestion/test-support";
import { chunkReport, type ChunkOptions } from "./chunk";
import { chunkMetadataSchema } from "./contracts";
import { chunkIdOf } from "./identity";
import { chunked, config, FIXTURES, outcomes, RUNTIME } from "./test-support";

const small = { config: config({ maxSize: 100, overlap: 25 }), runtime: RUNTIME };
const fixtures = () => ingest(path.resolve(FIXTURES));
const sentences = (n: number, tag = "rule") =>
  Array.from({ length: n }, (_, i) => `This is ${tag} number ${i} of the scheme.`).join(" ");
const txt = (content: string, overrides: Record<string, unknown> = {}) =>
  run({ "a.txt": content }, [entry("a.txt", overrides)]);
const ids = async (content: string, overrides: Record<string, unknown> = {}, options: ChunkOptions = small) =>
  chunked(chunkReport(await txt(content, overrides), options)).map((c) => c.metadata.chunkId);

describe("the committed fixtures", () => {
  it("splits them at a small size and matches the recorded spans and identities", async () => {
    const result = chunkReport(await fixtures(), small);
    expect(outcomes(result)).toEqual(["chunked", "chunked", "chunked", "chunked"]);
    expect(
      chunked(result).map(({ metadata: m }) =>
        [
          m.documentId.replace("synthetic-", ""),
          m.page ?? m.recordPointer ?? "file",
          `${m.startOffset}-${m.endOffset}`,
          m.length,
          m.overlapPrevious,
          m.boundary,
          m.chunkId.slice(0, 12),
        ].join(" "),
      ),
    ).toMatchInlineSnapshot(`
      [
        "note-ml file 0-116 72 0 unit_end 227e98b69fd6",
        "page-en file 0-62 62 0 blank_line fb6214c1bb93",
        "page-en file 55-155 100 7 blank_line 24a6d1b3b696",
        "page-en file 133-233 100 22 blank_line d9ebd59e5812",
        "page-en file 220-269 49 13 blank_line e685c138e240",
        "page-en file 255-328 73 14 blank_line 7c8477e4ca96",
        "page-en file 311-362 51 17 unit_end b0c7f877a454",
        "faq-hi /items/0 0-79 59 0 unit_end 685897f663e0",
        "faq-hi /items/1 0-75 54 0 unit_end 8c8ea838a9d8",
        "guideline-en 1 0-73 73 0 unit_end aee5667c24bb",
        "guideline-en 2 0-45 45 0 unit_end 6f544500985a",
      ]
    `);
    expect(result.fingerprint.slice(0, 12)).toMatchInlineSnapshot(`"c09acddae05c"`);
  });

  it("keeps every chunk an exact slice with the inherited metadata", async () => {
    const report = await fixtures();
    const sources = report.entries.flatMap((e) => (e.status === "ready" ? e.documents : []));
    const result = chunked(chunkReport(report, small));
    for (const chunk of result) {
      const m = chunk.metadata;
      const source = sources.find((d) => d.metadata.unitSha256 === m.unitSha256)!;
      expect(chunk).toBeInstanceOf(Document);
      expect(source.pageContent.slice(m.startOffset, m.endOffset)).toBe(chunk.pageContent);
      expect(metadataSchema.parse(source.metadata)).toEqual(
        Object.fromEntries(Object.keys(metadataSchema.shape).flatMap((k) => (k in m ? [[k, m[k as keyof typeof m]]] : []))),
      );
      expect(m).toMatchObject({ reviewStatus: "unreviewed", ingestionStatus: "ready", offsetUnit: "utf16_code_units", lengthUnit: "graphemes" });
      expect(chunkMetadataSchema.safeParse(m).success).toBe(true);
      expect(chunkMetadataSchema.safeParse({ ...m, extra: 1 }).success).toBe(false);
    }
    // 0-based and contiguous within each document.
    for (const id of new Set(result.map((c) => c.metadata.documentId))) {
      const own = result.filter((c) => c.metadata.documentId === id).map((c) => c.metadata.chunkIndex);
      expect(own).toEqual(own.map((_, i) => i));
    }
  });

  it("gives identical output on every run", async () => {
    const once = chunked(chunkReport(await fixtures(), small));
    expect(chunked(chunkReport(await fixtures(), small))).toEqual(once);
  });
});

describe("recorded splitting behaviour", () => {
  // Headings, a repeated paragraph, indented preformatted text, a long token and overlap.
  const page = [
    "<h1>Synthetic rules</h1>",
    "<p>Farmers receive support in three parts. Each part is paid after checks.</p>",
    "<p>Farmers receive support in three parts. Each part is paid after checks.</p>",
    "<h2>Who is excluded</h2>",
    "<p>Income tax payers are excluded. Institutional holders are excluded too.</p>",
    `<pre>step one\n    step two is indented and goes on for a while so that it must wrap\n    ${"x".repeat(130)}</pre>`,
  ].join("");

  it("matches the recorded spans, boundaries, overlap and identities", async () => {
    const result = chunkReport(await run({ "a.html": page }, [entry("a.html")]), small);
    const chunks = chunked(result);
    expect(chunks.map(({ metadata: m }) => `${m.startOffset}-${m.endOffset} ${m.length} ${m.overlapPrevious} ${m.boundary} ${m.chunkId.slice(0, 10)}`)).toMatchInlineSnapshot(`
      [
        "0-90 90 0 blank_line 7e92744d50",
        "69-163 94 21 blank_line 3ae7d434b6",
        "156-256 100 7 blank_line aa5103a917",
        "231-266 35 25 line cc92c96e3e",
        "258-336 78 8 line 7f3a5dbb65",
        "316-412 96 20 grapheme f21de6dd0e",
        "387-471 84 25 unit_end 82ef804fdd",
      ]
    `);
    expect(chunks.map((c) => c.pageContent)).toMatchInlineSnapshot(`
      [
        "# Synthetic rules

      Farmers receive support in three parts. Each part is paid after checks.",
        "is paid after checks.

      Farmers receive support in three parts. Each part is paid after checks.",
        "checks.

      ## Who is excluded

      Income tax payers are excluded. Institutional holders are excluded too.",
        "holders are excluded too.

      step one",
        "step one
          step two is indented and goes on for a while so that it must wrap",
        "so that it must wrap
          xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
      ]
    `);
    // The input really exercises these, whatever the snapshot says.
    expect(chunks.length).toBeGreaterThan(5);
    expect(chunks.some((c) => c.metadata.overlapPrevious > 0)).toBe(true);
    expect(chunks.some((c) => c.metadata.boundary === "grapheme")).toBe(true);
    expect(chunks.some((c) => c.pageContent.includes("## Who is excluded\n\nIncome tax"))).toBe(true);
    expect(chunks.some((c) => /(^|\n)    x/.test(c.pageContent))).toBe(true);
  });
});

describe("identity", () => {
  const content = sentences(12);

  it("changes every id with the chunking settings or runtime", async () => {
    const base = await ids(content);
    for (const options of [
      { ...small, config: config({ maxSize: 100, overlap: 24 }) },
      { ...small, runtime: { ...RUNTIME, icu: "next" } },
    ]) {
      const changed = await ids(content, {}, options);
      expect(changed.filter((id) => base.includes(id))).toEqual([]);
    }
  });

  it("separates source versions, metadata revisions and documents", async () => {
    const base = await ids(content);
    for (const changed of [
      await ids(`${content}\n`), // other bytes, same text
      await ids(content, { effectiveFrom: "2027-04-01" }),
      await ids(content, { documentId: "doc-b" }),
    ]) {
      expect(changed).toHaveLength(base.length);
      expect(changed.filter((id) => base.includes(id))).toEqual([]);
    }
  });

  it("separates identical PDF pages and identical JSON records", async () => {
    const line = "Same line.";
    const item = (id: string) => ({ id, question: "Same?", answer: "Same." });
    const report = await run(
      {
        "a.pdf": buildPdf([{ lines: [line] }, { lines: [line] }]),
        "b.json": JSON.stringify({ schemaVersion: 1, kind: "faq", items: [item("1"), item("2")] }),
      },
      [entry("a.pdf"), entry("b.json", { documentId: "doc-b" })],
    );
    const result = chunked(chunkReport(report, small));
    expect(result).toHaveLength(4);
    expect(new Set(result.map((c) => c.metadata.chunkContentSha256)).size).toBe(2);
    expect(new Set(result.map((c) => c.metadata.chunkId)).size).toBe(4);
  });
});

describe("chunk id", () => {
  const fields = {
    processingFingerprint: "a",
    metadataSha256: "b",
    page: 1,
    recordPointer: "/items/0",
    unitSha256: "c",
    chunkingFingerprint: "d",
    startOffset: 0,
    endOffset: 5,
    chunkContentSha256: "e",
  };

  it.each(Object.entries(fields))("depends on %s", (key, value) => {
    const changed = { ...fields, [key]: typeof value === "number" ? value + 1 : `${value}x` };
    expect(chunkIdOf(changed)).not.toBe(chunkIdOf(fields));
  });
});

describe("units stay separate", () => {
  it("never joins PDF pages or JSON records, however small", async () => {
    const report = await fixtures();
    const result = chunked(chunkReport(report, { config: config(), runtime: RUNTIME }));
    expect(result).toHaveLength(6); // one per unit at the default size
    expect(result.map((c) => c.metadata.page).filter(Boolean)).toEqual([1, 2]);
  });

  it("keeps a whole FAQ record; a long one loses its question in later chunks", async () => {
    const faq = (answer: string) =>
      run({ "a.json": JSON.stringify({ schemaVersion: 1, kind: "faq", items: [{ id: "q", question: "Who?", answer }] }) }, [entry("a.json")]);
    expect(chunked(chunkReport(await faq("Farmers."), small))).toHaveLength(1);

    const long = chunked(chunkReport(await faq(sentences(8)), small));
    expect(long.length).toBeGreaterThan(1);
    expect(long[0]!.pageContent).toContain("Question: Who?");
    for (const chunk of long.slice(1)) expect(chunk.pageContent).not.toContain("Question:");
  });
});

describe("eligibility", () => {
  it("chunks only ready entries and keeps the others distinguishable", async () => {
    const report = await run({ "good.txt": "Good text.", "bad.txt": "Bad \uFFFD text." }, [
      entry("good.txt"),
      entry("bad.txt", { documentId: "doc-b" }),
      entry("good.txt"),
      entry("missing.txt", { documentId: "doc-c" }),
    ]);
    const result = chunkReport(report, small);
    expect(outcomes(result)).toEqual(["chunked", "review_required", "duplicate", "file_not_found"]);
    expect(result.entries[3]).toMatchObject({ stage: "ingestion" });
    expect(chunked(result)).toHaveLength(1);
  });

  it("produces nothing when no document is eligible", async () => {
    const result = chunkReport(await txt("Bad \uFFFD text."), small);
    expect(outcomes(result)).toEqual(["review_required"]);
    expect(chunked(result)).toEqual([]);
  });
});

describe("source verification", () => {
  async function tampered(change: (document: Document) => void, options: ChunkOptions = small) {
    const report = await run({ "a.pdf": buildPdf([{ lines: ["Page one."] }, { lines: ["Page two."] }]) }, [entry("a.pdf")]);
    const first = report.entries[0]!;
    if (first.status !== "ready") throw new Error(first.status);
    change(first.documents[1]!);
    return chunkReport(report, options);
  }

  it.each<[string, (d: Document) => void, string]>([
    ["changed text", (d) => void (d.pageContent += "x"), "source_mismatch"],
    ["another version", (d) => void (d.metadata.versionId = sha256("other")), "source_mismatch"],
    ["changed metadata", (d) => void (d.metadata.sourceRef = "synthetic:other"), "source_mismatch"],
    ["another fingerprint", (d) => void (d.metadata.processingFingerprint = sha256("x")), "source_mismatch"],
    ["another content hash", (d) => void (d.metadata.contentSha256 = sha256("x")), "source_mismatch"],
    ["a missing field", (d) => void delete d.metadata.schemeCode, "invalid_metadata"],
    ["an unknown field", (d) => void (d.metadata.extra = 1), "invalid_metadata"],
    ["a review_required unit", (d) => void (d.metadata.ingestionStatus = "review_required"), "invalid_metadata"],
    ["oversized metadata", (d) => void (d.metadata.sourceRef = `synthetic:${"a".repeat(5000)}`), "metadata_too_large"],
  ])("fails the whole document for %s", async (_name, change, code) => {
    const result = await tampered(change);
    expect(outcomes(result)).toEqual([code]);
    expect(chunked(result)).toEqual([]); // the good first page is not released either
  });

  it("fails a document with a missing unit", async () => {
    const report = await run({ "a.pdf": buildPdf([{ lines: ["One."] }, { lines: ["Two."] }]) }, [entry("a.pdf")]);
    const first = report.entries[0]!;
    if (first.status !== "ready") throw new Error(first.status);
    first.documents.pop();
    expect(outcomes(chunkReport(report, small))).toEqual(["source_mismatch"]);
  });

  it("rejects malformed text defensively, even if ingestion let it through", async () => {
    const result = await tampered((d) => void (d.pageContent = "bad \ud800"));
    expect(outcomes(result)).toEqual(["malformed_text"]);
  });

  it("rejects a document without units, and input above the ingestion limit", async () => {
    const report = await txt("Some text.");
    const first = report.entries[0]!;
    if (first.status !== "ready") throw new Error(first.status);
    expect(outcomes(chunkReport(report, { ...small, limits: { inputCodePoints: 5 } }))).toEqual(["input_too_large"]);
    first.documents.length = 0;
    expect(outcomes(chunkReport(report, small))).toEqual(["empty_unit"]);
  });

  it("fails a document holding an oversized grapheme, releasing nothing from it", async () => {
    const report = await run(
      { "a.txt": `${sentences(6)}\n\na${"\u200D".repeat(900)}`, "b.txt": "Fine." },
      [entry("a.txt", { language: "mixed" }), entry("b.txt", { documentId: "doc-b" })],
    );
    const result = chunkReport(report, small);
    expect(outcomes(result)).toEqual(["oversized_grapheme", "chunked"]);
    expect(chunked(result).map((c) => c.metadata.documentId)).toEqual(["doc-b"]);
  });
});

describe("resource limits", () => {
  let report: IngestReport;
  const three = async () =>
    (report ??= await run(
      { "a.txt": sentences(10, "a"), "b.txt": sentences(40, "b"), "c.txt": "Short." },
      [entry("a.txt"), entry("b.txt", { documentId: "doc-b" }), entry("c.txt", { documentId: "doc-c" })],
    ));
  const limited = async (limits: ChunkOptions["limits"]) => chunkReport(await three(), { ...small, limits });
  const totals = async () => {
    const all = chunkReport(await three(), small).entries.map((e) => (e.status === "chunked" ? e.chunks : []));
    return {
      chunks: all.map((c) => c.length),
      graphemes: all.map((c) => c.reduce((n, d) => n + d.metadata.length, 0)),
      utf16: all.map((c) => c.reduce((n, d) => n + d.pageContent.length, 0)),
    };
  };

  it.each([
    ["chunksPerDocument", "chunks", "chunk_limit"],
    ["graphemesPerDocument", "graphemes", "grapheme_limit"],
    ["utf16PerDocument", "utf16", "utf16_limit"],
  ] as const)("enforces %s for one document only", async (limit, total, code) => {
    const size = (await totals())[total];
    expect(outcomes(await limited({ [limit]: size[1]! }))).toEqual(["chunked", "chunked", "chunked"]);
    const result = await limited({ [limit]: size[1]! - 1 });
    expect(outcomes(result)).toEqual(["chunked", code, "chunked"]);
    expect(chunked(result).map((c) => c.metadata.documentId)).not.toContain("doc-b");
  });

  it.each([
    ["chunksPerRun", "chunks", "run_chunk_limit"],
    ["graphemesPerRun", "graphemes", "run_grapheme_limit"],
    ["utf16PerRun", "utf16", "run_utf16_limit"],
  ] as const)("stops the run at %s", async (limit, total, code) => {
    const size = (await totals())[total];
    // Room for the first document and part of the second.
    const result = await limited({ [limit]: size[0]! + size[1]! - 1 });
    expect(outcomes(result)).toEqual(["chunked", code, code]);
    expect(new Set(chunked(result).map((c) => c.metadata.documentId))).toEqual(new Set(["doc-a"]));
  });

  it.each([{ chunksPerRun: 0 }, { utf16PerRun: -1 }, { graphemesPerRun: 1.5 }, { chunksPerDocument: Number.NaN }, { other: 1 }])(
    "rejects limits %j",
    async (limits) => {
      const input = await txt("x");
      expect(() => chunkReport(input, { ...small, limits })).toThrow();
    },
  );

  it("counts what overlap and variable chunk sizes add", async () => {
    // Alternating short and long paragraphs give the most repeated text.
    const text = Array.from({ length: 30 }, (_, i) => (i % 2 ? "word ".repeat(19).trim() : "one two three four five")).join("\n\n");
    const result = chunkReport(await txt(text), small);
    const first = result.entries[0]!;
    if (first.status !== "chunked") throw new Error(first.status);
    const output = first.chunks.reduce((n, c) => n + c.metadata.length, 0);
    expect(output).toBeGreaterThan(first.sourceGraphemes);
    const limited = chunkReport(await txt(text), { ...small, limits: { graphemesPerDocument: first.sourceGraphemes } });
    expect(outcomes(limited)).toEqual(["grapheme_limit"]);
    expect(chunked(limited)).toEqual([]);
  });
});
