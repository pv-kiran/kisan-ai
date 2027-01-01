// @vitest-environment node
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { entry, tempFolder } from "../ingestion/test-support";
import { main } from "./cli";
import { FIXTURES } from "./test-support";

afterEach(() => vi.restoreAllMocks());

function capture() {
  const output: string[] = [];
  vi.spyOn(console, "log").mockImplementation((text) => void output.push(String(text)));
  vi.spyOn(console, "error").mockImplementation((text) => void output.push(String(text)));
  return () => output.join("\n");
}

// A project root of its own, with an approved folder.
async function project(files: Record<string, string>, documents: unknown[]) {
  const root = await tempFolder();
  const folder = path.join(root, "data", "corpus");
  await mkdir(folder, { recursive: true });
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(folder, name), content);
  await writeFile(path.join(folder, "manifest.json"), JSON.stringify({ schemaVersion: 1, documents }));
  return root;
}
const MANIFEST = "data/corpus/manifest.json";

describe("chunk command", () => {
  it("reports counts, units and identity, and no document text", async () => {
    const output = capture();
    await expect(main([FIXTURES, "--max-size", "100", "--overlap", "25"], process.cwd())).resolves.toBe(0);
    expect(output()).toContain("4 chunked, 0 skipped, 0 failed");
    expect(output()).toContain("length in graphemes");
    expect(output()).toContain("not model tokens");
    expect(output()).toContain("UTF-16 units");
    expect(output()).not.toContain("instalments");
  });

  it("shows one document's chunks only when asked, with controls escaped", async () => {
    const root = await project(
      { "a.txt": "safe \u202Egnp.exe", "b.txt": "other words" },
      [entry("a.txt"), entry("b.txt", { documentId: "doc-b" })],
    );
    const output = capture();
    await expect(main([MANIFEST, "--show-text", "doc-a"], root)).resolves.toBe(0);
    expect(output()).toContain("safe ?gnp.exe");
    expect(output()).not.toContain("other words");
  });

  it("exits 1 when a document fails, and still chunks the rest", async () => {
    const root = await project({ "a.txt": "Good." }, [entry("a.txt"), entry("missing.txt")]);
    const output = capture();
    await expect(main([MANIFEST], root)).resolves.toBe(1);
    expect(output()).toContain("failed in ingestion (file_not_found)");
    expect(output()).toContain("1 chunked, 0 skipped, 1 failed");
  });

  it("says so when nothing was eligible", async () => {
    const root = await project({ "a.txt": "Bad \uFFFD" }, [entry("a.txt")]);
    const output = capture();
    await expect(main([MANIFEST], root)).resolves.toBe(0);
    expect(output()).toContain("skipped (review_required)");
    expect(output()).toContain("No eligible documents were chunked");
  });

  it.each([
    [[]],
    [["--max-size", "200"]],
    [[FIXTURES, "--max-size"]],
    [[FIXTURES, "--max-size", "abc"]],
    [[FIXTURES, "--max-size", "-5"]],
    [[FIXTURES, "--max-size", "200", "--max-size", "300"]],
    [[FIXTURES, "--out", "x"]],
  ])("exits 2 with usage for %j", async (args) => {
    const output = capture();
    await expect(main(args, process.cwd())).resolves.toBe(2);
    expect(output()).toContain("Usage:");
  });

  it.each([
    [["--max-size", "99"]],
    [["--max-size", "5000"]],
    [["--max-size", "100", "--overlap", "26"]],
  ])("exits 2 for invalid configuration %j", async (flags) => {
    const output = capture();
    await expect(main([FIXTURES, ...flags], process.cwd())).resolves.toBe(2);
    expect(output()).toContain("invalid_config");
  });

  it("exits 2 for an invalid manifest or a path outside the approved folders", async () => {
    const root = await project({}, []);
    const output = capture();
    await expect(main([MANIFEST], root)).resolves.toBe(2);
    expect(output()).toContain("manifest_invalid");
    await expect(main(["package.json"], process.cwd())).resolves.toBe(2);
    expect(output()).toContain("path_not_allowed");
  });
});
