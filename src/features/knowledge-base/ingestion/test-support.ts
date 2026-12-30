// Shared by the ingestion tests: temporary folders holding synthetic files and a manifest.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach } from "vitest";

import { ingest, type IngestOptions } from "./ingest";

const folders: string[] = [];
afterEach(async () => {
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true });
});

export async function tempFolder(): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), "kisan-ingest-"));
  folders.push(folder);
  return folder;
}

export function entry(file: string, overrides: Record<string, unknown> = {}) {
  const extension = path.extname(file).slice(1);
  return {
    documentId: "doc-a",
    path: file,
    format: extension,
    schemeCode: "SYN-SCHEME",
    sourceRef: "synthetic:source-a",
    documentType: "other",
    language: "en",
    jurisdiction: "central",
    ...overrides,
  };
}

export async function run(
  files: Record<string, string | Uint8Array>,
  documents: unknown[],
  options?: IngestOptions,
) {
  const folder = await tempFolder();
  for (const [name, content] of Object.entries(files)) {
    await writeFile(path.join(folder, name), content);
  }
  const manifest = path.join(folder, "manifest.json");
  await writeFile(manifest, JSON.stringify({ schemaVersion: 1, documents }));
  return ingest(manifest, options);
}
