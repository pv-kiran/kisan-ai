// @vitest-environment node
// A wrong splitter must abort the whole run. The splitter is replaced by one that is correct for
// the first document and wrong for the second.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { afterEach, expect, it, vi } from "vitest";

import { entry, run, tempFolder } from "../ingestion/test-support";
import { chunkReport } from "./chunk";
import { main } from "./cli";
import { config, FIXTURES, RUNTIME } from "./test-support";

vi.mock("./split", async (original) => {
  const real = await original<typeof import("./split")>();
  return {
    ...real,
    splitUnit: function* (options: Parameters<typeof real.splitUnit>[0]) {
      if (options.index.text === "Boom.") throw new Error("Boom. secret document text");
      for (const chunk of real.splitUnit(options)) {
        const wrong = options.index.text.startsWith("Page two") || options.index.text === "Second.";
        yield wrong ? { ...chunk, length: chunk.length + 1 } : chunk;
      }
    },
  };
});

afterEach(() => vi.restoreAllMocks());

it("throws instead of returning the documents that were fine", async () => {
  const report = await run({ "a.txt": "First.", "b.txt": "Second." }, [
    entry("a.txt"),
    entry("b.txt", { documentId: "doc-b" }),
  ]);
  expect(() => chunkReport(report, { config: config(), runtime: RUNTIME })).toThrow("integrity_size");
});

it("makes the command exit 2 and print no result", async () => {
  const output: string[] = [];
  vi.spyOn(console, "log").mockImplementation((text) => void output.push(String(text)));
  vi.spyOn(console, "error").mockImplementation((text) => void output.push(String(text)));
  await expect(main([FIXTURES], process.cwd())).resolves.toBe(2);
  expect(output.join("\n")).toBe("Chunking not run: integrity_size. Nothing was released.");
});

it("reports an unexpected failure without its message", async () => {
  const root = await tempFolder();
  const folder = path.join(root, "data", "corpus");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "a.txt"), "Boom.");
  await writeFile(path.join(folder, "manifest.json"), JSON.stringify({ schemaVersion: 1, documents: [entry("a.txt")] }));
  const output: string[] = [];
  vi.spyOn(console, "log").mockImplementation((text) => void output.push(String(text)));
  vi.spyOn(console, "error").mockImplementation((text) => void output.push(String(text)));
  await expect(main(["data/corpus/manifest.json"], root)).resolves.toBe(2);
  expect(output.join("\n")).toBe("Chunking not run: processing_failed. Nothing was released.");
});
