// @vitest-environment node
// The validator must accept everything the splitter produces: a disagreement aborts a whole run.
import { describe, expect, it } from "vitest";

import { entry, run } from "../ingestion/test-support";
import { chunkReport } from "./chunk";
import { chunked, config, outcomes, RUNTIME } from "./test-support";

const settings = { config: config({ maxSize: 100, overlap: 25 }), runtime: RUNTIME };
const word = (length: number) => "w".repeat(length);

describe("splitter and validator agree", () => {
  it.each([
    ["a forced cut just before a space", `${word(75)} ${word(40)}`, "txt"],
    ["a forced cut just before a line break", `${word(150)}\n${word(20)}`, "txt"],
    ["a line break before a spaced blank line", `<p>a</p><pre>${word(90)}\n${word(90)}\n \n\nnext</pre>`, "html"],
  ])("on %s", async (_name, content, format) => {
    const path = `a.${format}`;
    const result = chunkReport(await run({ [path]: content }, [entry(path)]), settings);
    expect(outcomes(result)).toEqual(["chunked"]);
  });

  it("on seeded random documents at an accepted size", async () => {
    const parts = [
      "a", "word ", " ", "  ", "\n", "\n\n", " \n", "\t", "\u00A0", ". ", "। ", "क्ष", "ഷി", "😀",
      "\n    ", "\n\u00A0 ", "\u0D4E ", "\u0600 ", "\u0600\u00A0", "\u0D4E\n", "\u0D4E", " \u00A0".repeat(30),
      "\t\u00A0".repeat(8), "क्\u200Dष", "കൃഷി ", "किसान ", word(40), word(75), word(76), word(130), `\n${" ".repeat(30)}`,
    ];
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let chunks = 0;
    for (let round = 0; round < 12; round++) {
      const files: Record<string, string> = {};
      // Plain text only: it is parsed in this process. HTML, which starts a worker per file, is
      // covered by the case above.
      const entries = [0, 1, 2, 3, 4].map((i) => {
        files[`${i}.txt`] = "x" + Array.from({ length: 5 + random(60) }, () => parts[random(parts.length)]).join("");
        return entry(`${i}.txt`, { documentId: `doc-${i}`, language: "mixed" });
      });
      const result = chunkReport(await run(files, entries), settings);
      // Every document is chunked, or refused for a limit of its own. None is skipped.
      for (const outcome of outcomes(result)) expect(["chunked", "oversized_indentation"]).toContain(outcome);
      chunks += chunked(result).length;
    }
    expect(chunks).toBeGreaterThan(300);
  });
});
