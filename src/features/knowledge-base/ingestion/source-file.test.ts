// @vitest-environment node
import { link, mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readBounded, resolveInside } from "./source-file";
import { tempFolder } from "./test-support";

async function setup() {
  const base = await tempFolder();
  const root = path.join(base, "root");
  const outside = path.join(base, "outside");
  await mkdir(path.join(root, "sub"), { recursive: true });
  await mkdir(outside);
  await writeFile(path.join(root, "sub", "ok.txt"), "ok");
  await writeFile(path.join(outside, "secret.txt"), "synthetic");
  return { root, outside };
}

describe("approved root", () => {
  it("allows a file below it", async () => {
    const { root } = await setup();
    await expect(resolveInside(root, "sub/ok.txt")).resolves.toMatch(/ok\.txt$/);
  });

  it.each([
    "../outside/secret.txt",
    "sub/../../outside/secret.txt",
    "sub\\..\\..\\outside\\secret.txt",
    "C:\\Windows\\win.ini",
    "/etc/passwd",
    "\\\\server\\share\\file.txt",
    "sub/ok.txt:stream",
  ])("refuses %s", async (relative) => {
    const { root } = await setup();
    await expect(resolveInside(root, relative)).rejects.toThrow("path_not_allowed");
  });

  // A junction needs no special rights on Windows; elsewhere "junction" makes a symlink.
  it("refuses a linked folder", async () => {
    const { root, outside } = await setup();
    await symlink(outside, path.join(root, "jump"), "junction");
    await expect(resolveInside(root, "jump/secret.txt")).rejects.toThrow("path_not_allowed");
  });

  it("refuses a symlinked file", async (context) => {
    const { root, outside } = await setup();
    try {
      await symlink(path.join(outside, "secret.txt"), path.join(root, "alias.txt"), "file");
    } catch {
      context.skip(); // Windows without the right to create file symlinks
    }
    await expect(resolveInside(root, "alias.txt")).rejects.toThrow("path_not_allowed");
  });

  it("refuses a file that has a second hard link", async () => {
    const { root, outside } = await setup();
    const alias = path.join(root, "alias.txt");
    await link(path.join(outside, "secret.txt"), alias);
    await expect(readBounded(await resolveInside(root, "alias.txt"), 100)).rejects.toThrow(
      "path_not_allowed",
    );
  });

  it("reads no more than the limit and refuses a directory", async () => {
    const { root } = await setup();
    const file = await resolveInside(root, "sub/ok.txt");
    await expect(readBounded(file, 2)).resolves.toEqual(Buffer.from("ok"));
    await expect(readBounded(file, 1)).rejects.toThrow("file_too_large");
    await expect(readBounded(path.join(root, "sub"), 100)).rejects.toThrow();
  });
});
