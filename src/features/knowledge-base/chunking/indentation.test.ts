// @vitest-environment node
// Indentation is never dropped or shortened. The small sizes reproduce the review's examples;
// the integration cases use sizes that the command accepts.
import { describe, expect, it } from "vitest";

import { entry, run } from "../ingestion/test-support";
import { chunkReport } from "./chunk";
import { chunked, config, expectInvariants, outcomes, plan, RUNTIME, split } from "./test-support";

const NBSP = "\u00A0";
const spaces = (n: number) => " ".repeat(n);

describe("the review's examples", () => {
  it("keeps the indentation of the first line of a unit", () => {
    expect(split("    alpha beta gamma delta", { maxSize: 12 })).toEqual(["    alpha", "beta gamma", "delta"]);
  });

  it("keeps indentation made with a no-break space", () => {
    const text = `aaaaaaaaaa\n${NBSP} word word word word`;
    expect(split(text, { maxSize: 12 })).toEqual(["aaaaaaaaaa", `${NBSP} word word`, "word word"]);
  });

  // Not a loss before the correction either; kept so that it stays that way.
  it("keeps an indented preformatted line's start", () => {
    const text = "Code:\n\n    if eligible then pay";
    expect(split(text, { maxSize: 16, format: "html" })).toEqual(["Code:\n\n    if", "eligible then", "pay"]);
  });

  it("cuts the long word, never the 90 spaces before it", () => {
    const text = `Code:\n\n${spaces(90)}${"y".repeat(30)}`;
    expect(split(text, { maxSize: 100, overlap: 25, format: "html" })).toEqual([
      "Code:",
      `${spaces(90)}${"y".repeat(10)}`,
      "y".repeat(29), // 9 repeated, as far back as the indentation allows, and 20 new
    ]);
  });

  it.each([`${spaces(45)}code line`, `x\n${spaces(45)}code line`])(
    "fails rather than shorten indentation that cannot fit: %j",
    (text) => {
      expect(() => plan(text, { maxSize: 20 })).toThrow("oversized_indentation");
    },
  );
});

describe("indentation", () => {
  it.each([
    ["spaces", spaces(8)],
    ["tabs", "\t\t\t"],
    ["no-break spaces", NBSP.repeat(6)],
    ["mixed", `\t ${NBSP} `],
  ])("stays whole with %s, with and without overlap", (_name, indent) => {
    const text = Array.from({ length: 8 }, (_, i) => `${indent}line ${i} has some words here`).join("\n");
    for (const overlap of [0, 5]) {
      for (const chunk of expectInvariants(text, { maxSize: 24, overlap })) {
        const content = text.slice(chunk.start, chunk.end);
        expect(content).not.toMatch(/^line /); // a line's first word never loses its indentation
      }
    }
  });

  it("applies the UTF-16 ceiling to indentation too", () => {
    const text = `a\n${spaces(12)}word`;
    expect(() => plan(text, { maxSize: 100, ceiling: 10 })).toThrow("oversized_indentation");
    expect(split(text, { maxSize: 100, ceiling: 13 })).toEqual(["a", `${spaces(12)}w`, "ord"]);
  });

  it("fits exactly when the indentation plus one grapheme is the whole chunk", () => {
    expect(split(`${spaces(19)}ab`, { maxSize: 20 })).toEqual([`${spaces(19)}a`, "b"]);
    expect(() => plan(`${spaces(20)}ab`, { maxSize: 20 })).toThrow("oversized_indentation");
  });

  it("may still leave out a long gap inside a line", () => {
    expect(split(`Name${spaces(30)}Amount`, { maxSize: 20 })).toEqual(["Name", "Amount"]);
  });
});

describe("through the pipeline at accepted sizes", () => {
  const chunk = async (content: string, size: number) => {
    const report = await run(
      { "a.html": content, "b.txt": "Fine." },
      [entry("a.html"), entry("b.txt", { documentId: "doc-b" })],
    );
    return chunkReport(report, { config: config({ maxSize: size, overlap: 25 }), runtime: RUNTIME });
  };
  const pre = (indent: number) => `<p>${"Intro words. ".repeat(20)}</p><pre>${spaces(indent)}${"y".repeat(150)}</pre>`;

  it("keeps preformatted indentation whole", async () => {
    const result = await chunk(pre(90), 100);
    expect(outcomes(result)).toEqual(["chunked", "chunked"]);
    const indented = chunked(result).filter((c) => c.pageContent.includes("y"));
    expect(indented[0]!.pageContent.startsWith(`${spaces(90)}y`)).toBe(true);
  });

  it("fails the whole document for oversized indentation and releases none of it", async () => {
    const result = await chunk(pre(120), 100);
    expect(outcomes(result)).toEqual(["oversized_indentation", "chunked"]);
    expect(chunked(result).map((c) => c.metadata.documentId)).toEqual(["doc-b"]);
  });
});

describe("grapheme overlap", () => {
  it("applies after a forced cut, even inside otherwise separated text", () => {
    const chunks = plan(`One two.\n\nx y ${"a".repeat(60)}`, { maxSize: 20, overlap: 5 });
    const afterForced = chunks.filter((_, i) => chunks[i - 1]?.boundary === "grapheme");
    expect(afterForced.length).toBeGreaterThan(0);
    expect(afterForced.every((c) => c.overlapPrevious === 5)).toBe(true);
  });
});
