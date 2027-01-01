// Checks one document's chunks against its ingestion units before any of them is released.
// Every failure is an IntegrityError: it would mean the chunker is wrong.
import type { Document } from "@langchain/core/documents";

import { metadataSchema, type ChunkSourceMetadata } from "../ingestion/contracts";
import { CHUNKER_VERSION, type ChunkingConfig, type ChunkLimits } from "./config";
import {
  chunkMetadataSchema,
  IntegrityError,
  type Boundary,
  type ChunkMetadata,
  type IntegrityCode,
} from "./contracts";
import { chunkContentSha256, chunkIdOf } from "./identity";
import type { GraphemeIndex } from "./measure";
import { hasContent } from "./split";

export type SourceUnit = { document: Document<ChunkSourceMetadata>; index: GraphemeIndex };

export type Expected = { config: ChunkingConfig; fingerprint: string; limits: ChunkLimits };

const INHERITED = Object.keys(metadataSchema.shape) as (keyof ChunkSourceMetadata)[];

function check(condition: boolean, code: IntegrityCode): void {
  if (!condition) throw new IntegrityError(code);
}

// Whether the text after a chunk contradicts its claimed boundary. "unit_end" is exact. The
// others only require what they name to be there; "grapheme" says that the splitter forced a
// cut, which can fall before any spacing, so the text cannot disprove it.
// `joined` is true if the chunk's last grapheme holds more than its last character: a space
// joined to a "prepend" character stays in the chunk, so it is spacing although not omitted.
function boundaryFits(text: string, end: number, joined: boolean, boundary: Boundary): boolean {
  let at = end;
  while (at < text.length && " \t\n\u00A0".includes(text.charAt(at))) at++;
  if (at === text.length || boundary === "unit_end") return at === text.length && boundary === "unit_end";
  const gap = text.slice(end, at);
  // Only a space or no-break space can be joined this way, and only a space is a break.
  const spaced = joined && text.charAt(end - 1) === " ";
  if (boundary === "blank_line") return gap.includes("\n\n");
  if (boundary === "line") return gap.includes("\n");
  if (boundary === "whitespace") return spaced || /[ \t\n]/.test(gap);
  if (boundary === "sentence") return spaced || gap !== "" || /[।॥]/.test(text.charAt(end - 1));
  return true;
}

// True if the line that `start` is on has indentation just before `start` and nothing else.
function cutsIndentation(text: string, start: number): boolean {
  let at = start;
  while (at > 0 && " \t\u00A0".includes(text.charAt(at - 1))) at--;
  return at < start && (at === 0 || text.charAt(at - 1) === "\n");
}

// Returns the number of UTF-16 units covered by the union of the chunk spans.
export function validateChunks(
  units: SourceUnit[],
  chunks: Document<ChunkMetadata>[],
  expected: Expected,
): number {
  const { config, limits } = expected;
  const ids = new Set<string>();
  let covered = 0;
  let graphemes = 0;
  let utf16 = 0;
  let next = 0; // the chunk being looked at

  check(chunks.length <= limits.chunksPerDocument, "integrity_size");
  for (const { document, index } of units) {
    const { text } = index;
    let previous = { start: -1, end: 0 };
    let count = 0;

    for (; next < chunks.length; next++, count++) {
      const chunk = chunks[next]!; // next is below the length
      const metadata = chunk.metadata;
      const sameUnit =
        metadata.page === document.metadata.page &&
        metadata.recordPointer === document.metadata.recordPointer &&
        metadata.unitSha256 === document.metadata.unitSha256;
      if (!sameUnit) break;

      check(chunkMetadataSchema.safeParse(metadata).success, "integrity_metadata");
      // First, so that a repeated chunk is named as one.
      check(!ids.has(metadata.chunkId), "integrity_duplicate");
      check(INHERITED.every((key) => metadata[key] === document.metadata[key]), "integrity_metadata");
      check(metadata.chunkIndex === next, "integrity_offsets");

      const { startOffset: start, endOffset: end } = metadata;
      check(start < end && end <= text.length, "integrity_offsets");
      check(text.slice(start, end) === chunk.pageContent, "integrity_offsets");
      check(start > previous.start && end > previous.end, "integrity_order");
      check(index.isBoundary(start) && index.isBoundary(end), "integrity_boundary");
      check(!cutsIndentation(text, start), "integrity_indentation");

      const length = index.ordinal(end) - index.ordinal(start);
      check(metadata.length === length && length <= config.maxSize, "integrity_size");
      check(end - start <= config.utf16Ceiling, "integrity_size");

      const overlap =
        start < previous.end ? index.ordinal(previous.end) - index.ordinal(start) : 0;
      check(metadata.overlapPrevious === overlap && overlap <= config.overlap, "integrity_overlap");

      // New text in every chunk, and nothing but whitespace between chunks.
      check(hasContent(text.slice(Math.max(start, previous.end), end)), "integrity_coverage");
      check(!hasContent(text.slice(previous.end, Math.max(start, previous.end))), "integrity_coverage");
      const joined = !index.isBoundary(end - 1);
      check(boundaryFits(text, end, joined, metadata.boundary), "integrity_boundary_kind");

      check(metadata.chunkerVersion === CHUNKER_VERSION, "integrity_identity");
      check(metadata.chunkingFingerprint === expected.fingerprint, "integrity_identity");
      check(metadata.chunkContentSha256 === chunkContentSha256(chunk.pageContent), "integrity_identity");
      check(metadata.chunkId === chunkIdOf(metadata), "integrity_identity");
      ids.add(metadata.chunkId);

      covered += end - Math.max(start, previous.end);
      graphemes += length;
      utf16 += end - start;
      previous = { start, end };
    }
    check(count > 0 && !hasContent(text.slice(previous.end)), "integrity_coverage");
  }
  check(next === chunks.length, "integrity_metadata"); // a chunk of no unit
  check(
    graphemes <= limits.graphemesPerDocument && utf16 <= limits.utf16PerDocument,
    "integrity_size",
  );
  return covered;
}
