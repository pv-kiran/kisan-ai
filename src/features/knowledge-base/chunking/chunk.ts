// Turns an ingestion report into validated chunks, one document at a time, in memory. A
// document's chunks are returned only when all of them have passed validation.
import { Document } from "@langchain/core/documents";

import { metadataSchema, type ChunkSourceMetadata, type IngestReport } from "../ingestion/contracts";
import { hashParts, metadataSha256Of, processingFingerprintOf, sha256, versionIdOf } from "../ingestion/identity";
import { documentsForChunking } from "../ingestion/ingest";
import { codePointLength } from "../ingestion/normalize";
import {
  CHUNK_LIMITS,
  CHUNKER_VERSION,
  chunkingFingerprint,
  limitsSchema,
  runtimeIdentity,
  SEGMENTER_LOCALE,
  type ChunkingConfig,
  type ChunkLimits,
  type RuntimeIdentity,
} from "./config";
import { ChunkError, type ChunkEntry, type ChunkErrorCode, type ChunkMetadata } from "./contracts";
import { chunkContentSha256, chunkIdOf } from "./identity";
import { GRAPHEME_MEASURE_ID, graphemeMeasure, indexGraphemes } from "./measure";
import { splitUnit } from "./split";
import { validateChunks, type SourceUnit } from "./validate";

export type ChunkOptions = {
  config: ChunkingConfig;
  limits?: Partial<ChunkLimits>;
  runtime?: RuntimeIdentity;
};

export type ChunkRun = {
  entries: ChunkEntry[];
  config: ChunkingConfig;
  fingerprint: string;
  runtime: RuntimeIdentity;
};

type Usage = { chunks: number; graphemes: number; utf16: number };

type Context = {
  config: ChunkingConfig;
  limits: ChunkLimits;
  fingerprint: string;
  graphemes: Intl.Segmenter;
  sentences: Intl.Segmenter;
  run: Usage;
};

// Chunking trusts nothing it can recompute.
function verifySource(units: Document<ChunkSourceMetadata>[], limits: ChunkLimits): void {
  const texts = units.map((unit) => unit.pageContent);
  if (texts.reduce((sum, text) => sum + codePointLength(text), 0) > limits.inputCodePoints) {
    throw new ChunkError("input_too_large");
  }
  // Before any hashing: UTF-8 encoding would replace a lone surrogate.
  if (texts.some((text) => !text.isWellFormed())) throw new ChunkError("malformed_text");
  const contentSha256 = hashParts(texts);
  const first = units[0]?.metadata;
  for (const { pageContent, metadata } of units) {
    // Before validation, which would parse an oversized value again and again.
    if (JSON.stringify(metadata).length > limits.sourceMetadataUtf16) {
      throw new ChunkError("metadata_too_large");
    }
    if (!metadataSchema.safeParse(metadata).success || metadata.ingestionStatus !== "ready") {
      throw new ChunkError("invalid_metadata");
    }
    const sameSource =
      metadata.versionId === first?.versionId &&
      metadata.metadataSha256 === first.metadataSha256 &&
      metadata.processingFingerprint === first.processingFingerprint;
    if (
      !sameSource ||
      metadata.unitSha256 !== sha256(pageContent) ||
      metadata.contentSha256 !== contentSha256 ||
      metadata.versionId !== versionIdOf(metadata.documentId, metadata.fileSha256) ||
      metadata.metadataSha256 !== metadataSha256Of(metadata) ||
      metadata.processingFingerprint !==
        processingFingerprintOf(metadata.versionId, metadata.parserVersion, metadata.preprocessingVersion)
    ) {
      throw new ChunkError("source_mismatch");
    }
  }
}

// Checked before each chunk is created, so output never grows past a limit.
function assertRoom(context: Context, document: Usage, length: number, utf16: number): void {
  const { limits, run } = context;
  const next = {
    chunks: document.chunks + 1,
    graphemes: document.graphemes + length,
    utf16: document.utf16 + utf16,
  };
  const over: [boolean, ChunkErrorCode][] = [
    [next.chunks > limits.chunksPerDocument, "chunk_limit"],
    [next.graphemes > limits.graphemesPerDocument, "grapheme_limit"],
    [next.utf16 > limits.utf16PerDocument, "utf16_limit"],
    [run.chunks + next.chunks > limits.chunksPerRun, "run_chunk_limit"],
    [run.graphemes + next.graphemes > limits.graphemesPerRun, "run_grapheme_limit"],
    [run.utf16 + next.utf16 > limits.utf16PerRun, "run_utf16_limit"],
  ];
  const exceeded = over.find(([is]) => is);
  if (exceeded) throw new ChunkError(exceeded[1]);
}

function chunkDocument(units: Document<ChunkSourceMetadata>[], context: Context) {
  if (units.length === 0) throw new ChunkError("empty_unit");
  verifySource(units, context.limits);
  const { config, fingerprint } = context;
  const chunks: Document<ChunkMetadata>[] = [];
  const sources: SourceUnit[] = [];
  const usage: Usage = { chunks: 0, graphemes: 0, utf16: 0 };
  let sourceGraphemes = 0;
  let sourceUtf16 = 0;

  for (const document of units) {
    const text = document.pageContent;
    const index = indexGraphemes(text, context.graphemes);
    sources.push({ document, index });
    sourceGraphemes += index.ordinal(text.length);
    sourceUtf16 += text.length;

    const before = chunks.length;
    for (const planned of splitUnit({
      format: document.metadata.format,
      config,
      index,
      measure: graphemeMeasure(index),
      sentences: context.sentences,
    })) {
      assertRoom(context, usage, planned.length, planned.end - planned.start);
      const content = text.slice(planned.start, planned.end);
      const withoutId = {
        ...document.metadata,
        ingestionStatus: "ready" as const, // verified above
        chunkContentSha256: chunkContentSha256(content),
        chunkingFingerprint: fingerprint,
        chunkerVersion: CHUNKER_VERSION,
        chunkIndex: chunks.length,
        startOffset: planned.start,
        endOffset: planned.end,
        offsetUnit: "utf16_code_units" as const,
        length: planned.length,
        lengthUnit: config.unit,
        overlapPrevious: planned.overlapPrevious,
        boundary: planned.boundary,
      };
      const metadata: ChunkMetadata = { ...withoutId, chunkId: chunkIdOf(withoutId) };
      chunks.push(new Document({ pageContent: content, metadata }));
      usage.chunks++;
      usage.graphemes += planned.length;
      usage.utf16 += content.length;
    }
    if (chunks.length === before) throw new ChunkError("empty_unit");
  }

  const coveredUtf16 = validateChunks(sources, chunks, context);
  return { chunks, usage, sourceGraphemes, sourceUtf16, coveredUtf16 };
}

// Only entries ingestion marked ready are chunked. An IntegrityError aborts the whole run.
export function chunkReport(report: IngestReport, options: ChunkOptions): ChunkRun {
  const { config } = options;
  const runtime = options.runtime ?? runtimeIdentity();
  const fingerprint = chunkingFingerprint(config, runtime, GRAPHEME_MEASURE_ID);
  const context: Context = {
    config,
    limits: limitsSchema.parse({ ...CHUNK_LIMITS, ...options.limits }),
    fingerprint,
    graphemes: new Intl.Segmenter(SEGMENTER_LOCALE, { granularity: "grapheme" }),
    sentences: new Intl.Segmenter(SEGMENTER_LOCALE, { granularity: "sentence" }),
    run: { chunks: 0, graphemes: 0, utf16: 0 },
  };

  // Once a run limit is reached, later documents fail with the same code.
  let exhausted: ChunkErrorCode | undefined;
  const entries = report.entries.map((entry): ChunkEntry => {
    const base = {
      index: entry.index,
      documentId: entry.documentId,
      units: entry.status === "failed" ? 0 : entry.units.length,
    };
    if (entry.status === "failed") {
      return { ...base, status: "failed", stage: "ingestion", code: entry.code };
    }
    if (entry.status !== "ready") return { ...base, status: "skipped", reason: entry.status };

    const failed = (code: ChunkErrorCode): ChunkEntry => ({ ...base, status: "failed", stage: "chunking", code });
    if (exhausted) return failed(exhausted);
    try {
      // Through the publication boundary of ingestion.
      const units = documentsForChunking({ entries: [entry], bytesRead: 0 });
      const { usage, ...result } = chunkDocument(units, context);
      context.run.chunks += usage.chunks;
      context.run.graphemes += usage.graphemes;
      context.run.utf16 += usage.utf16;
      return { ...base, status: "chunked", ...result };
    } catch (error) {
      if (!(error instanceof ChunkError)) throw error;
      if (error.code.startsWith("run_")) exhausted = error.code;
      return failed(error.code);
    }
  });
  return { entries, config, fingerprint, runtime };
}
