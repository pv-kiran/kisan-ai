// Codes only. Library messages can quote document text, so they are never passed on.
export const INGEST_ERRORS = [
  "manifest_invalid",
  "metadata_invalid",
  "unsupported_format",
  "path_not_allowed",
  "file_not_found",
  "read_failed",
  "file_too_large",
  "run_byte_limit",
  "content_mismatch",
  "invalid_encoding",
  "malformed_unicode",
  "schema_invalid",
  "empty",
  "encrypted",
  "too_many_pages",
  "content_too_large",
  "parse_failed",
  "parse_timeout",
  "parser_out_of_memory",
] as const;

export type IngestErrorCode = (typeof INGEST_ERRORS)[number];

export class IngestError extends Error {
  constructor(readonly code: IngestErrorCode) {
    super(code);
  }
}
