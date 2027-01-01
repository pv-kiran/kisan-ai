import type { Document } from "@langchain/core/documents";
import { z } from "zod";

import type { IngestErrorCode } from "./errors";
import { LIMITS } from "./limits";

const slug = z.string().max(100).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

// A lone surrogate would be silently replaced by a later UTF-8 write.
const wellFormed = (value: string) => value.isWellFormed();

// Recorded for provenance, never fetched.
const sourceRef = z.union([
  z.string().regex(/^synthetic:[a-z0-9-]+$/),
  z.url({ protocol: /^https$/ }).refine((value) => {
    const url = URL.parse(value);
    return wellFormed(value) && url !== null && !url.username && !url.password;
  }),
]);

// What a developer declares. Anything not declared stays absent; nothing is inferred.
const declared = {
  documentId: slug,
  format: z.enum(["pdf", "html", "txt", "json"]),
  // Same format and values as the constraints on public.schemes.
  schemeCode: z.string().max(50).regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/),
  sourceRef,
  documentType: z.enum(["guideline", "circular", "faq", "notification", "portal_page", "other"]),
  language: z.enum(["en", "ml", "hi", "mixed"]),
  jurisdiction: z.enum(["central", "kerala"]),
  issuingAuthority: z.string().trim().min(1).max(200).refine(wellFormed).optional(),
  publishedOn: z.iso.date().optional(),
  effectiveFrom: z.iso.date().optional(),
};

// The order in which declared metadata is serialized for metadataSha256. A missing optional
// value is written as null. The file path is not metadata and is never included.
export const METADATA_FIELDS = Object.keys(declared) as (keyof typeof declared)[];

// Strict: a manifest cannot set a review status or any other field that is not listed.
export const manifestEntrySchema = z.strictObject({ ...declared, path: z.string().min(1).max(260) });
export type ManifestEntry = z.infer<typeof manifestEntrySchema>;

// Entries are validated one by one, so one bad entry does not reject the others.
export const manifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  documents: z.array(z.unknown()).min(1).max(LIMITS.documentsPerRun),
});

export const metadataSchema = z.strictObject({
  ...declared,
  versionId: sha256, // document identity + original file bytes
  metadataSha256: sha256, // every declared field, see METADATA_FIELDS
  processingFingerprint: sha256, // versionId + parser and preprocessing versions
  parserVersion: z.string(),
  preprocessingVersion: z.string(),
  // The only value ingestion can produce. "ready" below is a technical status, not a review.
  reviewStatus: z.literal("unreviewed"),
  ingestionStatus: z.enum(["ready", "review_required"]),
  fileSha256: sha256,
  contentSha256: sha256,
  unitSha256: sha256,
  page: z.number().int().positive().optional(),
  recordPointer: z.string().optional(),
  recordId: z.string().optional(), // as supplied in a JSON file
});
export type ChunkSourceMetadata = z.infer<typeof metadataSchema>;

export type ReviewReason =
  | "no_text_layer"
  | "empty_pages"
  | "script_mismatch"
  | "misplaced_vowel_signs"
  | "replacement_characters"
  | "private_use_characters"
  | "control_characters_removed"
  | "hidden_content_excluded"
  | "struck_through_text"
  | "list_numbering_uncertain"
  | "parser_warnings"
  | "complex_table"
  | "pdf_annotations"
  | "pdf_annotations_unchecked"
  | "excessive_combining_marks";

// One PDF page, one JSON record, or a whole text or HTML file.
export type UnitReport = {
  page?: number;
  recordPointer?: string;
  recordId?: string;
  // What was noticed on this PDF page.
  notes: ReviewReason[];
  codePoints: number;
  sha256: string;
};

type Entry = { index: number; documentId?: string };
type Extracted = Entry & {
  fileSha256: string;
  contentSha256: string;
  versionId: string;
  metadataSha256: string;
  processingFingerprint: string;
  units: UnitReport[];
  // Indexes of earlier entries with identical text. Nothing is merged.
  sameContentAs: number[];
};

export type EntryResult =
  | (Entry & { status: "failed"; code: IngestErrorCode })
  | (Extracted & { status: "duplicate"; duplicateOf: number })
  | (Extracted & {
      status: "ready" | "review_required";
      reasons: ReviewReason[];
      documents: Document<ChunkSourceMetadata>[];
    });

export type IngestReport = { entries: EntryResult[]; bytesRead: number };
