import { sha256 } from "../ingestion/identity";
import type { ChunkMetadata } from "./contracts";

export const chunkContentSha256 = (content: string) => sha256(content);

// The source occurrence, how it was processed and chunked, the position and the text.
export function chunkIdOf(
  metadata: Pick<
    ChunkMetadata,
    | "processingFingerprint"
    | "metadataSha256"
    | "page"
    | "recordPointer"
    | "unitSha256"
    | "chunkingFingerprint"
    | "startOffset"
    | "endOffset"
    | "chunkContentSha256"
  >,
): string {
  return sha256(
    JSON.stringify([
      "chunk/1",
      metadata.processingFingerprint,
      metadata.metadataSha256,
      metadata.page ?? null,
      metadata.recordPointer ?? null,
      metadata.unitSha256,
      metadata.chunkingFingerprint,
      metadata.startOffset,
      metadata.endOffset,
      metadata.chunkContentSha256,
    ]),
  );
}
