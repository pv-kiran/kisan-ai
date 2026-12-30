// @vitest-environment node
import { writeFile } from "node:fs/promises";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { formatReport, main } from "./cli";
import { entry, run, tempFolder } from "./test-support";

afterEach(() => vi.restoreAllMocks());

const MANIFEST = "tests/fixtures/ingestion/manifest.json";

function capture() {
  const output: string[] = [];
  vi.spyOn(console, "log").mockImplementation((text) => void output.push(String(text)));
  vi.spyOn(console, "error").mockImplementation((text) => void output.push(String(text)));
  return () => output.join("\n");
}

describe("ingest command", () => {
  it("prints no document text by default", async () => {
    const output = capture();
    await expect(main([MANIFEST], process.cwd())).resolves.toBe(0);
    expect(output()).toContain("4 ready");
    expect(output()).not.toContain("instalments");
  });

  it("prints one document only when asked", async () => {
    const output = capture();
    await main([MANIFEST, "--show-text", "synthetic-page-en"], process.cwd());
    expect(output()).toContain("instalments");
    expect(output()).not.toContain("Page two");
  });

  it("escapes terminal and direction controls", async () => {
    const report = await run({ "a.txt": "safe \u202Egnp.exe ക്\u200D" }, [
      entry("a.txt", { language: "mixed" }),
    ]);
    expect(formatReport(report, "doc-a")).toContain("safe ?gnp.exe ക്\u200D");
  });

  it("refuses a manifest outside the approved folders", async () => {
    const output = capture();
    const manifest = path.join(await tempFolder(), "manifest.json");
    await writeFile(manifest, "{}");
    await expect(main([manifest], process.cwd())).resolves.toBe(2);
    expect(output()).toContain("path_not_allowed");
  });

  it.each([[[]], [[MANIFEST, "--out", "x"]], [[MANIFEST, "--show-text"]]])(
    "explains usage for %j",
    async (args) => {
      const output = capture();
      await expect(main(args, process.cwd())).resolves.toBe(2);
      expect(output()).toContain("Usage:");
    },
  );
});
