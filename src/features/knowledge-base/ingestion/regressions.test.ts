// @vitest-environment node
// One group per finding of the Phase 2A independent review. Expected values are written out, or
// computed here independently of the code under test.
import { createHash } from "node:crypto";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { buildPdf } from "../../../../tests/fixtures/ingestion/pdf-builder";
import { main } from "./cli";
import type { EntryResult, IngestReport } from "./contracts";
import { documentsForChunking } from "./ingest";
import { normalizeText, qualityReasons } from "./normalize";
import { entry, run, tempFolder } from "./test-support";

afterEach(() => vi.restoreAllMocks());

const sha = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");

function extracted(result: EntryResult | undefined) {
  if (result?.status !== "ready" && result?.status !== "review_required") {
    throw new Error(`no documents: ${JSON.stringify(result)}`);
  }
  return result;
}
const only = (report: IngestReport) => extracted(report.entries[0]);

async function html(body: string) {
  const file = `<html><body>${body}</body></html>`;
  const result = only(await run({ "a.html": file }, [entry("a.html")]));
  return { ...result, text: result.documents[0]?.pageContent };
}

describe("F1 button text", () => {
  it("keeps accordion headings and other buttons", async () => {
    const { text } = await html(
      `<main><h3><button type="button">Who is not eligible?</button></h3><div>Income tax payers.</div>
       <button>Documents required</button><span>Land record.</span></main>`,
    );
    expect(text).toBe(
      "### Who is not eligible?\n\nIncome tax payers.\n\nDocuments required\nLand record.",
    );
  });
});

describe("F2 linked notices", () => {
  it.each([
    "<main><p>Body.</p></main>",
    "<p>Body.</p><article>Teaser</article>",
  ])("keeps link-only blocks next to %s", async (content) => {
    const { text } = await html(
      `${content}<div><a href="#">Deadline extended</a> <a href="#">Revised exclusions</a></div>
       <ul><li><a href="#">Amendment 2027</a></li><li><a href="#">Order 12</a></li></ul>`,
    );
    expect(text).toContain("Deadline extended Revised exclusions");
    expect(text).toContain("- Amendment 2027\n- Order 12");
  });
});

describe("F3 list numbers", () => {
  it.each([
    ['<ol start="0"><li>a</li><li>b</li></ol>', "0. a\n1. b"],
    ['<ol start="-2"><li>a</li><li>b</li></ol>', "-2. a\n-1. b"],
    ['<ol><li value="7">a</li><li>b</li><li value="0">c</li></ol>', "7. a\n8. b\n0. c"],
    ['<ol start="x"><li>a</li></ol>', "1. a"],
    ["<ol reversed><li>a</li><li>b</li><li>c</li></ol>", "3. a\n2. b\n1. c"],
    ['<ol reversed start="10"><li>a</li><li value="4">b</li><li>c</li></ol>', "10. a\n4. b\n3. c"],
  ])("numbers %s", async (list, expected) => {
    const result = await html(list);
    expect(result.text).toBe(expected);
    expect(result.status).toBe("ready");
  });
});

describe("F6 table rows", () => {
  it("keeps a category and its amount on one line, whatever the cells contain", async () => {
    const { text, status } = await html(
      `<table><tr><th>Category</th><th>Benefit</th></tr>
       <tr><td><p>Small farmer</p></td><td><div><p>₹6,000</p><p>a year</p></div></td></tr>
       <tr><td></td><td><ul><li>seed</li><li>tools</li></ul></td></tr></table>`,
    );
    expect(text).toBe("Category | Benefit\nSmall farmer | ₹6,000 a year\n| - seed - tools");
    expect(status).toBe("ready");
  });

  it.each([
    '<table><tr><td rowspan="2">A</td><td>1</td></tr><tr><td>2</td></tr></table>',
    '<table><tr><td colspan="2">A</td></tr></table>',
    "<table><tr><td><table><tr><td>inner</td></tr></table></td></tr></table>",
  ])("asks for review of %s", async (table) => {
    expect((await html(table)).reasons).toContain("complex_table");
  });
});

describe("F4 long whitespace runs", () => {
  it("leaves a long run before a character unchanged", () => {
    const text = `a${" \t\u00A0".repeat(30_000)}x`;
    expect(normalizeText(text)).toMatchObject({ text });
    expect(normalizeText(`x${" ".repeat(90_000)}\ny`)).toMatchObject({ text: "x\ny" });
  });
});

describe("F5 annotations and form values", () => {
  const widget = "/Type/Annot/Subtype/Widget/FT/Tx/T(f)/V(REVISED)/Rect[0 0 200 40]";
  const note = "/Type/Annot/Subtype/FreeText/Rect[0 0 200 40]/DA(/F1 12 Tf)/Contents(SUPERSEDED)";

  it.each([widget, note])("asks for review of a page with %s", async (annotation) => {
    const pdf = buildPdf([{ lines: ["Plain."] }, { lines: ["Marked."], annotations: [annotation] }]);
    const result = only(await run({ "a.pdf": pdf }, [entry("a.pdf")]));
    expect(result.status).toBe("review_required");
    // pdf.js may also warn while reading an annotation, so other reasons can accompany it.
    expect(result.reasons).toContain("pdf_annotations");
    expect(result.units[0]!.notes).toEqual([]);
    expect(result.units[1]!.notes).toContain("pdf_annotations");
  });

  it("does not flag links", async () => {
    const pdf = buildPdf([{ lines: ["Linked."], linkUri: "https://example.invalid/" }]);
    expect(only(await run({ "a.pdf": pdf }, [entry("a.pdf")])).status).toBe("ready");
  });
});

describe("F8 and F9 identities", () => {
  const lines = ["Same page."];

  it("gives repeated identical pages one hash and distinct provenance", async () => {
    const pdf = buildPdf([{ lines }, { lines }]);
    const result = only(await run({ "a.pdf": pdf }, [entry("a.pdf")]));
    expect(result.documents.map((d) => [d.metadata.page, d.metadata.unitSha256])).toEqual([
      [1, sha("Same page.")],
      [2, sha("Same page.")],
    ]);
  });

  it("derives every identity as documented", async () => {
    const file = "Eligible farmers receive ₹6,000 a year.";
    const result = only(await run({ "a.txt": file }, [entry("a.txt")]));
    const { metadata } = result.documents[0]!; // one text file, one document
    const versionId = sha(JSON.stringify(["doc-a", sha(file)]));
    expect(metadata).toMatchObject({
      fileSha256: sha(file),
      versionId,
      unitSha256: sha(file),
      contentSha256: sha(JSON.stringify([file])),
      metadataSha256: sha(
        JSON.stringify([
          ["documentId", "doc-a"],
          ["format", "txt"],
          ["schemeCode", "SYN-SCHEME"],
          ["sourceRef", "synthetic:source-a"],
          ["documentType", "other"],
          ["language", "en"],
          ["jurisdiction", "central"],
          ["issuingAuthority", null],
          ["publishedOn", null],
          ["effectiveFrom", null],
        ]),
      ),
      processingFingerprint: sha(JSON.stringify([versionId, "utf8/1", "4"])),
    });
  });

  it("keeps unit boundaries in the content hash", async () => {
    const report = await run(
      {
        "one.pdf": buildPdf([{ lines: ["alpha", "beta"] }]),
        "two.pdf": buildPdf([{ lines: ["alpha"] }, { lines: ["beta"] }]),
      },
      [entry("one.pdf"), entry("two.pdf")],
    );
    const [one, two] = report.entries.map(extracted);
    expect(one!.documents.map((d) => d.pageContent).join("\n")).toBe("alpha\nbeta");
    expect(two!.documents.map((d) => d.pageContent).join("\n")).toBe("alpha\nbeta");
    expect(one!.contentSha256).not.toBe(two!.contentSha256);
  });

  it("keeps one version with conflicting metadata distinguishable", async () => {
    const report = await run({ "a.txt": "Text." }, [
      entry("a.txt", { effectiveFrom: "2026-04-01" }),
      entry("a.txt", { effectiveFrom: "2027-04-01" }),
    ]);
    const [a, b] = report.entries.map(extracted);
    expect(a!.versionId).toBe(b!.versionId);
    expect(a!.metadataSha256).not.toBe(b!.metadataSha256);
  });

  it("never drops a new source version because its text and metadata are unchanged", async () => {
    const report = await run({ "a.txt": "Text.", "b.txt": "Text.\r\n" }, [
      entry("a.txt"),
      entry("b.txt"),
    ]);
    expect(report.entries.map((e) => e.status)).toEqual(["ready", "ready"]);
    const [a, b] = report.entries.map(extracted);
    expect(a!.versionId).not.toBe(b!.versionId);
    expect(b!.sameContentAs).toEqual([0]);
    expect(documentsForChunking(report)).toHaveLength(2);
  });

  it("excludes review_required documents from chunking", async () => {
    const report = await run({ "a.txt": "Good.", "b.txt": "Bad \uFFFD" }, [
      entry("a.txt"),
      entry("b.txt", { documentId: "doc-b" }),
    ]);
    expect(only({ ...report, entries: report.entries.slice(1) }).documents).toHaveLength(1);
    expect(documentsForChunking(report).map((d) => d.metadata.documentId)).toEqual(["doc-a"]);
  });
});

describe("L1 approved folders that are links", () => {
  it.each(["data", "data/corpus"])("refuses a linked %s", async (linked) => {
    const project = await tempFolder();
    const outside = await tempFolder();
    const target = path.join(outside, ...(linked === "data" ? ["corpus"] : []));
    await mkdir(target, { recursive: true });
    await writeFile(path.join(target, "manifest.json"), "{}");
    if (linked === "data/corpus") await mkdir(path.join(project, "data"));
    await symlink(outside, path.join(project, linked), "junction");

    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(main(["data/corpus/manifest.json"], project)).resolves.toBe(2);
    expect(errors.mock.calls.join()).toContain("path_not_allowed");
  });
});

describe("L3 L4 L5 L6 L7 L8", () => {
  it("writes ordinals plainly and keeps real superscripts", async () => {
    const { text } = await html("<p>31<sup>st</sup> March, 2<sup>nd</sup>, 10<sup>2</sup></p>");
    expect(text).toBe("31st March, 2nd, 10^2");
  });

  it("separates block elements", async () => {
    const { text } = await html(
      "<fieldset><legend>Category</legend>Small farmer</fieldset><center>Note</center>After",
    );
    expect(text).toBe("Category\nSmall farmer\n\nNote\nAfter");
  });

  it("keeps list paragraphs and nesting together", async () => {
    const { text } = await html(
      "<ol><li><p>Clause.</p><p>More.</p><ul><li>sub</li></ul></li><li>Next.</li></ol>",
    );
    expect(text).toBe("1. Clause.\n   More.\n   - sub\n2. Next.");
  });

  it("keeps preformatted indentation", async () => {
    const { text } = await html("<p>Form:</p><pre>  a\n      b</pre>");
    expect(text).toBe("Form:\n\n  a\n      b");
  });

  it("keeps image descriptions and option labels", async () => {
    const { text } = await html(
      `<img alt="Deadline 31 March"><img alt=""><p>Body.</p>
       <select><option>Small farmers</option><option>Tenant farmers</option></select>`,
    );
    expect(text).toBe("[Image: Deadline 31 March]\nBody.\n\nSmall farmers\nTenant farmers");
  });

  it("compares letters with letters in the script ratio", () => {
    // One Malayalam letter among nine letters is below the threshold, however many marks it has.
    expect(qualityReasons(["കാാാാാാ abcdefgh"], "ml")).toEqual(["script_mismatch"]);
  });

  it("does not join words across a vertical tab or next-line character", () => {
    expect(normalizeText("not\veligible\u0085here")).toMatchObject({ text: "not\neligible\nhere" });
  });

  it("keeps the supplied record id next to the pointer", async () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      kind: "faq",
      items: [{ id: "faq-7", question: "Q", answer: "A" }],
    });
    const result = only(await run({ "a.json": json }, [entry("a.json")]));
    expect(result.documents[0]!.metadata).toMatchObject({
      recordPointer: "/items/0",
      recordId: "faq-7",
    });
  });
});

describe("found by the focused re-review", () => {
  it.each([
    ["<ul><li>a</li>Note: x</ul>", "- a\nNote: x"],
    ["<div><li>a</li><span>after</span></div>", "- a\nafter"],
    ["<ol><li>a</li> <!-- c --> <li>b</li></ol>", "1. a\n2. b"],
  ])("does not glue text to a list item: %s", async (body, expected) => {
    expect((await html(body)).text).toBe(expected);
  });

  it("counts list and table text once against the limit", async () => {
    const cell = "a".repeat(200_000);
    const item = "b".repeat(200_000);
    const { status } = await html(
      `<table><tr><td>${cell}</td></tr></table><ul><li><ul><li>${item}</li></ul></li></ul>`,
    );
    expect(status).toBe("ready");
  });

  it("keeps the text of a nested preformatted block", async () => {
    const result = await html("<pre>a<pre>b</pre>c</pre>");
    expect(result.text).toBe("a\nb\nc"); // the inner block is on its own line
    expect(result.status).toBe("ready");
  });

  it("keeps preformatted indentation inside a list item", async () => {
    const { text } = await html("<ul><li><pre>a\n  b</pre></li></ul>");
    expect(text).toBe("- a\n    b");
  });

  it("flags a control character instead of turning it into a space", async () => {
    const result = await html("<p>6\u0001000</p>");
    expect(result.text).toBe("6000");
    expect(result.reasons).toContain("control_characters_removed");
  });

  it("keeps option group labels", async () => {
    const { text } = await html('<select><optgroup label="Kerala"><option>Paddy</option></optgroup></select>');
    expect(text).toBe("Kerala\nPaddy");
  });
});
