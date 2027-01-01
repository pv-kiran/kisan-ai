import { z } from "zod";

import { sha256 } from "../ingestion/identity";
import { LIMITS } from "../ingestion/limits";

// Bump when the same input and settings can produce different chunks.
export const CHUNKER_VERSION = "recursive-spans/2";
export const BOUNDARY_POLICY_VERSION = "2";
// "und" is not used: the runtime resolves it to the machine's default locale.
export const SEGMENTER_LOCALE = "en";

export const SIZE = { default: 800, min: 100, max: 4_000, utf16PerGrapheme: 8 } as const;

export const CHUNK_LIMITS = {
  chunksPerDocument: 5_000,
  chunksPerRun: 20_000,
  // Output, overlap included. A document holds at most 500,000 code points (1,000,000 UTF-16
  // units) after ingestion, so these allow 1.5 times that.
  graphemesPerDocument: 750_000,
  utf16PerDocument: 1_500_000,
  // A run holds at most 20 documents (10,000,000 code points); this allows 1.2 times that.
  graphemesPerRun: 12_000_000,
  utf16PerRun: 24_000_000,
  // Source metadata is repeated on every chunk and revalidated each time.
  sourceMetadataUtf16: 4_096,
  inputCodePoints: LIMITS.codePoints,
} as const;

export type ChunkLimits = { [K in keyof typeof CHUNK_LIMITS]: number };

const positive = z.number().int().positive();
export const limitsSchema = z.strictObject({
  chunksPerDocument: positive,
  chunksPerRun: positive,
  graphemesPerDocument: positive,
  utf16PerDocument: positive,
  graphemesPerRun: positive,
  utf16PerRun: positive,
  sourceMetadataUtf16: positive,
  inputCodePoints: positive,
});

const configInput = z
  .strictObject({
    maxSize: z.number().int().min(SIZE.min).max(SIZE.max).default(SIZE.default),
    overlap: z.number().int().min(0).optional(),
    unit: z.literal("graphemes").default("graphemes"),
  })
  .transform((input) => ({
    unit: input.unit,
    maxSize: input.maxSize,
    // A tenth of the size unless given: 80 for the default 800.
    overlap: input.overlap ?? Math.floor(input.maxSize / 10),
    utf16Ceiling: input.maxSize * SIZE.utf16PerGrapheme,
  }))
  .refine((config) => config.overlap <= Math.floor(config.maxSize / 4));

export type ChunkingConfig = z.output<typeof configInput>;

export function resolveConfig(input: unknown = {}): ChunkingConfig | undefined {
  const parsed = configInput.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}

// Everything about the runtime that can move a boundary.
export type RuntimeIdentity = {
  icu: string;
  unicode: string;
  requestedLocale: string;
  graphemeLocale: string;
  sentenceLocale: string;
};

export function runtimeIdentity(): RuntimeIdentity {
  const resolved = (granularity: "grapheme" | "sentence") =>
    new Intl.Segmenter(SEGMENTER_LOCALE, { granularity }).resolvedOptions().locale;
  return {
    icu: process.versions.icu ?? "unknown",
    unicode: process.versions.unicode ?? "unknown",
    requestedLocale: SEGMENTER_LOCALE,
    graphemeLocale: resolved("grapheme"),
    sentenceLocale: resolved("sentence"),
  };
}

export function chunkingFingerprint(
  config: ChunkingConfig,
  runtime: RuntimeIdentity,
  measureId: string,
): string {
  // Fixed order: the serialization is part of the identity.
  return sha256(
    JSON.stringify([
      ["chunker", CHUNKER_VERSION],
      ["boundaryPolicy", BOUNDARY_POLICY_VERSION],
      ["measure", measureId],
      ["unit", config.unit],
      ["maxSize", config.maxSize],
      ["overlap", config.overlap],
      ["utf16Ceiling", config.utf16Ceiling],
      ["icu", runtime.icu],
      ["unicode", runtime.unicode],
      ["requestedLocale", runtime.requestedLocale],
      ["graphemeLocale", runtime.graphemeLocale],
      ["sentenceLocale", runtime.sentenceLocale],
    ]),
  );
}
