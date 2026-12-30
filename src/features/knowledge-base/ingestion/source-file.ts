import { lstat, open, realpath } from "node:fs/promises";
import path from "node:path";

import { IngestError } from "./errors";
import { assertLocalPath } from "./local-path";

export function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== "" && relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative);
}

function fsError(error: unknown): IngestError {
  const missing = error instanceof Error && "code" in error && error.code === "ENOENT";
  return new IngestError(missing ? "file_not_found" : "read_failed");
}

// Returns the real path of a file below `root`. Links and junctions are refused at every level.
export async function resolveInside(root: string, relative: string): Promise<string> {
  assertLocalPath(relative);
  // ":" covers drive letters and NTFS alternate data streams.
  const segments = relative.split(/[\\/]/);
  if (path.isAbsolute(relative) || relative.includes(":") || segments.includes("..")) {
    throw new IngestError("path_not_allowed");
  }
  try {
    const realRoot = await realpath(root);
    let current = realRoot;
    for (const segment of segments) {
      current = path.join(current, segment);
      if ((await lstat(current)).isSymbolicLink()) throw new IngestError("path_not_allowed");
    }
    const real = await realpath(current);
    if (!isInside(realRoot, real)) throw new IngestError("path_not_allowed");
    return real;
  } catch (error) {
    throw error instanceof IngestError ? error : fsError(error);
  }
}

// Reads at most `maxBytes`. The same bytes are hashed and parsed, so a later change to the
// file cannot make them disagree.
export async function readBounded(file: string, maxBytes: number): Promise<Buffer> {
  const handle = await open(file, "r").catch((error: unknown) => {
    throw fsError(error);
  });
  try {
    const stats = await handle.stat();
    // A second hard link could be a name for a file outside the approved root.
    if (!stats.isFile() || stats.nlink > 1) throw new IngestError("path_not_allowed");
    if (stats.size > maxBytes) throw new IngestError("file_too_large");

    const buffer = Buffer.alloc(stats.size + 1); // one spare byte to notice growth
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    if (length > stats.size) throw new IngestError("read_failed");
    return buffer.subarray(0, length);
  } catch (error) {
    throw error instanceof IngestError ? error : fsError(error);
  } finally {
    await handle.close();
  }
}
