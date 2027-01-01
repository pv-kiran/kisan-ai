import type { Document } from "@langchain/core/documents";
import { z } from "zod";

import { metadataSchema } from "../ingestion/contracts";
import type { IngestErrorCode } from "../ingestion/errors";

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const offset = z.number().int().min(0);

export const BOUNDARIES = [
  "unit_end",
  "blank_line",
  "line",
  "sentence",
  "whitespace",
  "grapheme",
] as const;
export type Boundary = (typeof BOUNDARIES)[number];

// Every ingestion field is inherited unchanged; the object stays strict.
export const chunkMetadataSchema = metadataSchema.extend({
  ingestionStatus: z.literal("ready"),
  chunkId: sha256,
  chunkContentSha256: sha256,
  chunkingFingerprint: sha256,
  chunkerVersion: z.string(),
  chunkIndex: offset, // 0-based within the document, by unit order and then startOffset
  startOffset: offset, // into the unit's normalized text, inclusive
  endOffset: z.number().int().positive(), // exclusive
  offsetUnit: z.literal("utf16_code_units"),
  length: z.number().int().positive(),
  lengthUnit: z.literal("graphemes"),
  overlapPrevious: offset, // in lengthUnit; 0 for the first chunk of a unit
  // What the chunk ends at. Advisory: it is the splitter's own report. The validator checks
  // "unit_end" exactly and rejects other values only where the text contradicts them.
  boundary: z.enum(BOUNDARIES),
});
export type ChunkMetadata = z.infer<typeof chunkMetadataSchema>;

// Failures that exclude one document.
export const CHUNK_ERRORS = [
  "invalid_metadata",
  "source_mismatch",
  "malformed_text",
  "empty_unit",
  "oversized_grapheme",
  "oversized_indentation",
  "input_too_large",
  "metadata_too_large",
  "chunk_limit",
  "grapheme_limit",
  "utf16_limit",
  "run_chunk_limit",
  "run_grapheme_limit",
  "run_utf16_limit",
] as const;
export type ChunkErrorCode = (typeof CHUNK_ERRORS)[number];

export class ChunkError extends Error {
  constructor(readonly code: ChunkErrorCode) {
    super(code);
  }
}

// Failures that mean the chunker is wrong. They abort the run, and nothing is released.
export type IntegrityCode =
  | "integrity_offsets"
  | "integrity_order"
  | "integrity_duplicate"
  | "integrity_coverage"
  | "integrity_indentation"
  | "integrity_boundary"
  | "integrity_boundary_kind"
  | "integrity_size"
  | "integrity_overlap"
  | "integrity_metadata"
  | "integrity_identity";

export class IntegrityError extends Error {
  constructor(readonly code: IntegrityCode) {
    super(code);
  }
}

type Entry = { index: number; documentId?: string; units: number };

export type ChunkEntry =
  | (Entry & { status: "failed"; stage: "ingestion"; code: IngestErrorCode })
  | (Entry & { status: "failed"; stage: "chunking"; code: ChunkErrorCode })
  | (Entry & { status: "skipped"; reason: "review_required" | "duplicate" })
  | (Entry & {
      status: "chunked";
      chunks: Document<ChunkMetadata>[];
      sourceGraphemes: number;
      sourceUtf16: number;
      coveredUtf16: number;
    });
