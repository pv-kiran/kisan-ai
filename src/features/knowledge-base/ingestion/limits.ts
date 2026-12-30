const MIB = 1024 * 1024;

export const LIMITS = {
  // Bytes on disk, checked before anything is parsed.
  fileBytes: { pdf: 10 * MIB, html: 2 * MIB, txt: 2 * MIB, json: MIB },
  manifestBytes: 256 * 1024,
  documentsPerRun: 20, // manifest entries
  totalBytes: 50 * MIB, // bytes read from document files in one run, failed ones included
  pdfPages: 100,
  // Unicode code points of extracted text per document, not UTF-16 units or bytes.
  codePoints: 500_000,
  // Longest run of combining marks that is still normalized. Ordinary text in any language uses a
  // few; Unicode's stream-safe format stops at 30. A heuristic, not a rule of valid Unicode.
  combiningMarkRun: 64,
  parserTimeoutMs: 30_000, // PDF and HTML: worker start, import and parse
  workerHeapMb: 256, // JavaScript heap of the worker only, not process memory
} as const;

export type Format = keyof typeof LIMITS.fileBytes;

// Change these when extraction or preprocessing output can change.
export const PARSER_VERSIONS: Record<Format, string> = {
  pdf: "pdfjs-dist@6.5.438/1",
  html: "parse5@8.1.1/2",
  txt: "utf8/1",
  json: "json/1",
};
export const PREPROCESSING_VERSION = "3";
