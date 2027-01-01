// How ingestion identities are derived. Chunking recomputes them with the same functions.
import { createHash } from "node:crypto";

import { METADATA_FIELDS, type ManifestEntry } from "./contracts";

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
// JSON keeps the boundaries: ["ab"] and ["a","b"] hash differently.
export const hashParts = (parts: string[]) => sha256(JSON.stringify(parts));

export const versionIdOf = (documentId: string, fileSha256: string) =>
  hashParts([documentId, fileSha256]);

export const metadataSha256Of = (declared: Partial<Omit<ManifestEntry, "path">>) =>
  sha256(JSON.stringify(METADATA_FIELDS.map((field) => [field, declared[field] ?? null])));

export const processingFingerprintOf = (
  versionId: string,
  parserVersion: string,
  preprocessingVersion: string,
) => sha256(JSON.stringify([versionId, parserVersion, preprocessingVersion]));
