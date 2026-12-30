// @vitest-environment node
import * as fs from "node:fs/promises";

import { describe, expect, it, vi } from "vitest";

import { main } from "./cli";
import { ingest } from "./ingest";
import { resolveInside } from "./source-file";

// Spies that pass through, to show that nothing touches the filesystem.
vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return { ...real, lstat: vi.fn(real.lstat), open: vi.fn(real.open), realpath: vi.fn(real.realpath) };
});

describe("L10 remote and device paths", () => {
  it.each([
    "\\\\server\\share\\manifest.json",
    "//server/share/manifest.json",
    "\\\\?\\C:\\manifest.json",
    "\\\\.\\pipe\\x",
    "data/corpus/NUL",
    "data/corpus/com1.json",
  ])("refuses %s before touching the filesystem", async (manifest) => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(main([manifest], process.cwd())).resolves.toBe(2);
    expect(errors.mock.calls.join()).toContain("path_not_allowed");
    await expect(ingest(manifest)).rejects.toThrow("path_not_allowed");
    await expect(resolveInside(process.cwd(), manifest)).rejects.toThrow("path_not_allowed");
    for (const spy of [fs.lstat, fs.open, fs.realpath]) expect(spy).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});
