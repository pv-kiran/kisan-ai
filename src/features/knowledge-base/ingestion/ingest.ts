import path from "node:path";

import { Document } from "@langchain/core/documents";

import {
  manifestEntrySchema,
  manifestSchema,
  metadataSchema,
  type EntryResult,
  type IngestReport,
  type ManifestEntry,
  type ReviewReason,
} from "./contracts";
import { IngestError } from "./errors";
import {
  hashParts,
  metadataSha256Of,
  processingFingerprintOf,
  sha256,
  versionIdOf,
} from "./identity";
import { LIMITS, PARSER_VERSIONS, PREPROCESSING_VERSION, type Format } from "./limits";
import { assertLocalPath } from "./local-path";
import { codePointLength, normalizeText, qualityReasons } from "./normalize";
import { runParser, type ParserOptions } from "./run-parser";
import { readBounded, resolveInside } from "./source-file";
import { decodeUtf8, loadJson, type RawUnit } from "./text-loaders";

const EXTENSIONS: Record<Format, string[]> = {
  pdf: [".pdf"],
  html: [".html", ".htm"],
  txt: [".txt"],
  json: [".json"],
};

export type IngestOptions = { parser?: ParserOptions; totalBytes?: number };

type Seen = { index: number; key: string };

async function extract(
  format: Format,
  bytes: Buffer,
  parser: ParserOptions | undefined,
): Promise<{ units: RawUnit[]; flags: ReviewReason[] }> {
  const isPdf = bytes.subarray(0, 5).toString("latin1") === "%PDF-";
  if (isPdf !== (format === "pdf")) throw new IngestError("content_mismatch");
  if (format === "pdf") return runParser({ kind: "pdf", bytes: new Uint8Array(bytes) }, parser);

  const text = decodeUtf8(bytes);
  if (text.includes("\0")) throw new IngestError("content_mismatch");
  if (format === "txt") return { units: [{ text }], flags: [] };
  if (format === "json") return { units: loadJson(text), flags: [] };
  if (!/<(!doctype html|html|head|body|main|article|div|p|h[1-6]|table|ul|ol)\b/i.test(text)) {
    throw new IngestError("content_mismatch");
  }
  return runParser({ kind: "html", html: text }, parser);
}

// A lone surrogate has no UTF-8 encoding: hashing would replace it with U+FFFD, so different
// strings would get one hash. Nothing is repaired or removed; the whole entry fails.
function assertWellFormed(units: RawUnit[]): void {
  if (units.some((unit) => !unit.text.isWellFormed() || unit.recordId?.isWellFormed() === false)) {
    throw new IngestError("malformed_unicode");
  }
}

function assertTextLimit(texts: string[]): void {
  const total = texts.reduce((sum, text) => sum + codePointLength(text), 0);
  if (total > LIMITS.codePoints) throw new IngestError("content_too_large");
}

// Runs the manifest's documents one at a time and keeps the results in memory. Nothing is
// written, fetched or sent anywhere.
export async function ingest(
  manifestPath: string,
  options: IngestOptions = {},
): Promise<IngestReport> {
  assertLocalPath(manifestPath);
  const root = path.dirname(path.resolve(manifestPath));
  const manifestFile = await resolveInside(root, path.basename(manifestPath));
  const manifestBytes = await readBounded(manifestFile, LIMITS.manifestBytes);
  let manifestJson: unknown;
  try {
    manifestJson = JSON.parse(decodeUtf8(manifestBytes).replace(/^\uFEFF/, ""));
  } catch {
    throw new IngestError("manifest_invalid");
  }
  const manifest = manifestSchema.safeParse(manifestJson);
  if (!manifest.success) throw new IngestError("manifest_invalid");

  const totalLimit = options.totalBytes ?? LIMITS.totalBytes;
  let bytesRead = 0;
  // Filled only by entries that produced text, so a failed entry never hides a later one.
  const seen = new Map<string, Seen[]>();
  const entries: EntryResult[] = [];

  async function one(entry: ManifestEntry, index: number): Promise<EntryResult> {
    const { path: relative, ...declared } = entry;
    const format = entry.format;
    if (!EXTENSIONS[format].includes(path.extname(relative).toLowerCase())) {
      throw new IngestError("unsupported_format");
    }

    const file = await resolveInside(root, relative);
    const remaining = totalLimit - bytesRead;
    const limit = LIMITS.fileBytes[format];
    const bytes = await readBounded(file, Math.min(limit, remaining)).catch((error: unknown) => {
      const overRun = error instanceof IngestError && error.code === "file_too_large";
      throw overRun && remaining < limit ? new IngestError("run_byte_limit") : error;
    });
    bytesRead += bytes.length;

    const fileSha256 = sha256(bytes);
    const extracted = await extract(format, bytes, options.parser);
    assertWellFormed(extracted.units); // before any normalization or content hashing
    assertTextLimit(extracted.units.map((unit) => unit.text));

    let removedControls = false;
    const units = extracted.units.map((unit) => {
      const normalized = normalizeText(unit.text);
      if (normalized.excessiveMarks) {
        // Kept exactly as extracted. It gets no Document, and its hash covers this raw text.
        const notes: ReviewReason[] = [...(unit.notes ?? []), "excessive_combining_marks"];
        return { ...unit, notes };
      }
      removedControls ||= normalized.removedControls;
      return { ...unit, text: normalized.text };
    });
    const texts = units.map((unit) => unit.text);
    assertTextLimit(texts); // NFC can lengthen a few characters

    const hasText = texts.some((text) => text !== "");
    // A PDF without text is probably scanned and needs review; other formats are just empty.
    if (!hasText && format !== "pdf") throw new IngestError("empty");

    const unitNotes = units.flatMap((unit) => unit.notes ?? []);
    const reasons: ReviewReason[] = [
      ...new Set([...extracted.flags, ...unitNotes]),
      ...qualityReasons(texts, entry.language),
    ];
    if (removedControls) reasons.push("control_characters_removed");
    if (!hasText) reasons.push("no_text_layer");
    else if (texts.includes("")) reasons.push("empty_pages");
    const status = reasons.length === 0 ? "ready" : "review_required";

    const versionId = versionIdOf(entry.documentId, fileSha256);
    const contentSha256 = hashParts(texts);
    const metadataSha256 = metadataSha256Of(declared);
    const parserVersion = PARSER_VERSIONS[format];
    const processingFingerprint = processingFingerprintOf(
      versionId,
      parserVersion,
      PREPROCESSING_VERSION,
    );
    const unitReports = units.map((unit) => ({
      page: unit.page,
      recordPointer: unit.recordPointer,
      recordId: unit.recordId,
      notes: unit.notes ?? [],
      codePoints: codePointLength(unit.text),
      sha256: sha256(unit.text),
    }));

    // Documents without text all look alike, so they are never compared.
    const earlier = hasText ? (seen.get(contentSha256) ?? []) : [];
    // Only a truly repeated entry is a duplicate: same file bytes, same metadata, same
    // processing. A changed file is a new version even if its text reads the same.
    const key = `${processingFingerprint}:${metadataSha256}`;
    const original = [...seen.values()].flat().find((other) => other.key === key);
    const common = {
      index,
      documentId: entry.documentId,
      fileSha256,
      contentSha256,
      versionId,
      metadataSha256,
      processingFingerprint,
      units: unitReports,
      sameContentAs: earlier.map((other) => other.index),
    };
    if (original) return { ...common, status: "duplicate", duplicateOf: original.index };

    const documents = units.flatMap((unit, i) => {
      // Empty and unnormalized units are still listed in unitReports.
      if (unit.text === "" || unit.notes?.includes("excessive_combining_marks")) return [];
      const metadata = metadataSchema.safeParse({
        ...declared,
        versionId,
        metadataSha256,
        processingFingerprint,
        parserVersion,
        preprocessingVersion: PREPROCESSING_VERSION,
        reviewStatus: "unreviewed",
        ingestionStatus: status,
        fileSha256,
        contentSha256,
        unitSha256: unitReports[i]?.sha256,
        page: unit.page,
        recordPointer: unit.recordPointer,
        recordId: unit.recordId,
      });
      if (!metadata.success) throw new IngestError("metadata_invalid");
      return [new Document({ pageContent: unit.text, metadata: metadata.data })];
    });

    // Scans without text are listed under an empty content hash, which is never compared.
    const group = hasText ? contentSha256 : "";
    seen.set(group, [...(seen.get(group) ?? []), { index, key }]);
    return { ...common, status, reasons, documents };
  }

  for (const [index, raw] of manifest.data.documents.entries()) {
    const parsed = manifestEntrySchema.safeParse(raw);
    if (!parsed.success) {
      const badFormat = parsed.error.issues.some((issue) => issue.path[0] === "format");
      const code = badFormat ? "unsupported_format" : "metadata_invalid";
      entries.push({ index, status: "failed", code });
      continue;
    }
    try {
      entries.push(await one(parsed.data, index));
    } catch (error) {
      if (!(error instanceof IngestError)) throw error; // a bug, not a bad document
      const { documentId } = parsed.data;
      entries.push({ index, documentId, status: "failed", code: error.code });
    }
  }
  return { entries, bytesRead };
}

// The only documents later phases may chunk. "ready" means technically usable, not verified,
// published or cleared to be sent to an AI provider.
export function documentsForChunking(report: IngestReport) {
  return report.entries.flatMap((entry) => (entry.status === "ready" ? entry.documents : []));
}
