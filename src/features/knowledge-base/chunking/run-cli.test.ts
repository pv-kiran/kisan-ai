// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { runCli } from "../../../../scripts/run-cli.mjs";

const before = process.exitCode;
afterEach(() => {
  process.exitCode = before;
  vi.restoreAllMocks();
});

describe("command loader", () => {
  it("exits 2 for a command that cannot be loaded, and names no path", async () => {
    const output: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...text) => void output.push(text.join(" ")));
    await runCli("src/features/knowledge-base/does-not-exist.ts");
    expect(process.exitCode).toBe(2);
    expect(output).toEqual(["Command not run: load_failed."]);
  });
});
