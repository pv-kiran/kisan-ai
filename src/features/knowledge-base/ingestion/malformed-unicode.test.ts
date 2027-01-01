// @vitest-environment node
// A JSON escape can put a lone surrogate into a string. Strict UTF-8 decoding cannot see it, and
// UTF-8 encoding replaces every lone surrogate with U+FFFD, so different strings gave one hash.
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import { buildPdf } from "../../../../tests/fixtures/ingestion/pdf-builder";
import { documentsForChunking } from "./ingest";
import { entry, run } from "./test-support";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

// The escapes stay escapes in the file, which is therefore valid UTF-8.
const faq = (answer: string, id = "q1") =>
  `{"schemaVersion":1,"kind":"faq","items":[{"id":"${id}","question":"Q","answer":"${answer}"}]}`;

describe("lone surrogates", () => {
  it("shows why they are rejected: distinct strings, identical encoding and hash", () => {
    const [first, second] = ["a\ud800", "a\udbff"];
    expect(first).not.toBe(second);
    expect(Buffer.from(first!)).toEqual(Buffer.from(second!));
    expect(sha(first!)).toBe(sha(second!));
  });

  it.each([
    ["a high surrogate", faq("amount \\ud800 due")],
    ["a low surrogate", faq("amount \\udc00 due")],
    ["a reversed pair", faq("amount \\udc00\\ud800 due")],
    ["one in a record id", faq("fine", "q\\ud800")],
  ])("fails a file with %s and releases nothing", async (_name, json) => {
    const report = await run({ "a.json": json }, [entry("a.json")]);
    expect(report.entries[0]).toEqual({
      index: 0,
      documentId: "doc-a",
      status: "failed",
      code: "malformed_unicode",
    });
    expect(documentsForChunking(report)).toEqual([]);
  });

  it("checks what a parser returns, not only JSON", async () => {
    const workerUrl = pathToFileURL(path.resolve("tests/fixtures/ingestion/workers/lone-surrogate.mjs"));
    const report = await run({ "a.html": "<p>x</p>" }, [entry("a.html")], { parser: { workerUrl } });
    expect(report.entries[0]).toMatchObject({ status: "failed", code: "malformed_unicode" });
  });

  // A limitation the guard cannot close: the substitute is well-formed, only wrong.
  it("records that pdf.js turns a lone surrogate in a font map into another character", async () => {
    const pdf = buildPdf([{ unicodeLines: ["bad \ud800 text"] }]);
    const report = await run({ "a.pdf": pdf }, [entry("a.pdf")]);
    expect(documentsForChunking(report).map((d) => d.pageContent)).toEqual(["bad \u{10000} text"]);
  });

  it("does not affect valid pairs, emoji, joiners, Malayalam or Hindi", async () => {
    const answer = "𝔸 😀 👨‍👩‍👧 അവന്‍ क्‍ष";
    const escaped = faq("\\ud83d\\ude00 " + answer);
    const report = await run({ "a.json": escaped }, [entry("a.json", { language: "mixed" })]);
    expect(documentsForChunking(report).map((d) => d.pageContent)).toEqual([
      `Question: Q\nAnswer: 😀 ${answer.normalize("NFC")}`,
    ]);
  });
});
