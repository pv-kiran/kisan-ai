import { approvedPath, printable } from "../ingestion/cli";
import { IngestError } from "../ingestion/errors";
import { ingest } from "../ingestion/ingest";
import { chunkReport, type ChunkRun } from "./chunk";
import { resolveConfig, SIZE } from "./config";
import { IntegrityError, type ChunkEntry } from "./contracts";

const USAGE =
  "Usage: npm run chunk -- <manifest.json> [--max-size N] [--overlap N] [--show-text <documentId>]";

type Args = { manifest: string; maxSize?: number; overlap?: number; showText?: string };

function parseArgs([manifest, ...rest]: string[]): Args | undefined {
  if (!manifest || manifest.startsWith("--")) return undefined;
  const args: Args = { manifest };
  const seen = new Set<string>();
  for (let i = 0; i < rest.length; i += 2) {
    const [flag, value] = [rest[i] ?? "", rest[i + 1]];
    if (value === undefined || seen.has(flag)) return undefined;
    seen.add(flag);
    if (flag === "--show-text") args.showText = value;
    else if (flag === "--max-size" && /^\d+$/.test(value)) args.maxSize = Number(value);
    else if (flag === "--overlap" && /^\d+$/.test(value)) args.overlap = Number(value);
    else return undefined;
  }
  return args;
}

// Nearest-rank percentile of an ascending list.
const percentile = (sorted: number[], p: number) =>
  sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;
const mean = (values: number[]) =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;

export function statistics(run: ChunkRun) {
  const chunked = run.entries.flatMap((entry) => (entry.status === "chunked" ? [entry] : []));
  const chunks = chunked.flatMap((entry) => entry.chunks.map((chunk) => chunk.metadata));
  const lengths = chunks.map((chunk) => chunk.length).sort((a, b) => a - b);
  // A chunk that starts at offset 0 has nothing before it to repeat.
  const followers = chunks.filter((chunk, i) => {
    const before = chunks[i - 1];
    return (
      before?.versionId === chunk.versionId &&
      before.metadataSha256 === chunk.metadataSha256 &&
      before.page === chunk.page &&
      before.recordPointer === chunk.recordPointer
    );
  });
  const overlaps = followers.map((chunk) => chunk.overlapPrevious).sort((a, b) => a - b);
  const sum = (key: "sourceGraphemes" | "sourceUtf16" | "coveredUtf16") =>
    chunked.reduce((total, entry) => total + entry[key], 0);
  const units = (status: ChunkEntry["status"]) =>
    run.entries.reduce((total, entry) => total + (entry.status === status ? entry.units : 0), 0);
  return {
    documents: {
      chunked: chunked.length,
      skipped: run.entries.filter((entry) => entry.status === "skipped").length,
      failed: run.entries.filter((entry) => entry.status === "failed").length,
    },
    units: { chunked: units("chunked"), skipped: units("skipped"), failed: units("failed") },
    chunks: chunks.length,
    length: {
      min: lengths[0] ?? 0,
      max: lengths.at(-1) ?? 0,
      mean: mean(lengths),
      median: percentile(lengths, 50),
      p95: percentile(lengths, 95),
    },
    overlap: {
      followers: followers.length,
      overlapped: overlaps.filter((value) => value > 0).length,
      min: overlaps[0] ?? 0,
      mean: mean(overlaps),
      max: overlaps.at(-1) ?? 0,
    },
    sourceGraphemes: sum("sourceGraphemes"),
    chunkGraphemes: lengths.reduce((a, b) => a + b, 0),
    sourceUtf16: sum("sourceUtf16"),
    coveredUtf16: sum("coveredUtf16"),
    diagnostics: {
      forced_grapheme_split: chunks.filter((chunk) => chunk.boundary === "grapheme").length,
      no_overlap: overlaps.filter((value) => value === 0).length,
    },
  };
}

function entryLine(entry: ChunkEntry): string {
  const head = `[${entry.index}] ${entry.documentId ?? "(invalid entry)"}:`;
  if (entry.status === "failed") return `${head} failed in ${entry.stage} (${entry.code})`;
  if (entry.status === "skipped") return `${head} skipped (${entry.reason})`;
  return `${head} chunked | ${entry.units} unit(s) | ${entry.chunks.length} chunk(s)`;
}

// Counts, lengths and identities only, unless one document's text is asked for.
export function formatRun(run: ChunkRun, durationMs: number, showText?: string): string {
  const stats = statistics(run);
  const { config, runtime } = run;
  const { documents, units, length, overlap, diagnostics } = stats;
  const lines = run.entries.map(entryLine);
  lines.push(
    `documents: ${documents.chunked} chunked, ${documents.skipped} skipped, ${documents.failed} failed` +
      ` | units: ${units.chunked} chunked, ${units.skipped} skipped, ${units.failed} failed`,
  );
  if (documents.chunked === 0) lines.push("No eligible documents were chunked: there are no chunks.");
  else {
    lines.push(
      `chunks: ${stats.chunks} | length in graphemes: min ${length.min}, median ${length.median},` +
        ` mean ${length.mean}, p95 ${length.p95}, max ${length.max}`,
      `overlap in graphemes, target ${config.overlap}: ${overlap.overlapped} of ${overlap.followers}` +
        ` following chunks overlap; min ${overlap.min}, mean ${overlap.mean}, max ${overlap.max}`,
      `coverage: ${stats.coveredUtf16} of ${stats.sourceUtf16} UTF-16 units;` +
        ` ${stats.sourceUtf16 - stats.coveredUtf16} omitted, all separator whitespace and no indentation`,
      `redundancy: ${stats.chunkGraphemes} chunk graphemes for ${stats.sourceGraphemes} source` +
        ` graphemes (ratio ${(stats.chunkGraphemes / stats.sourceGraphemes).toFixed(2)})`,
      `diagnostics: forced_grapheme_split ${diagnostics.forced_grapheme_split},` +
        ` no_overlap ${diagnostics.no_overlap}`,
    );
  }
  lines.push(
    `config: max ${config.maxSize} graphemes (not model tokens), overlap ${config.overlap},` +
      ` ceiling ${config.utf16Ceiling} UTF-16 units`,
    `fingerprint ${run.fingerprint.slice(0, 12)} | ICU ${runtime.icu}, Unicode ${runtime.unicode},` +
      ` locale ${runtime.graphemeLocale}/${runtime.sentenceLocale} | Node ${process.version}`,
    `duration ${durationMs} ms (ingestion and chunking); all chunks are unreviewed`,
  );
  for (const entry of run.entries) {
    if (showText === undefined || entry.documentId !== showText || entry.status !== "chunked") continue;
    for (const { pageContent, metadata } of entry.chunks) {
      const place = metadata.page ? `page ${metadata.page}` : (metadata.recordPointer ?? "file");
      const span = `[${metadata.startOffset}, ${metadata.endOffset})`;
      lines.push(
        printable(`--- [${entry.index}] chunk ${metadata.chunkIndex}, ${place} ${span} ---`),
        printable(pageContent),
      );
    }
  }
  return lines.join("\n");
}

export async function main(argv: string[], projectRoot: string): Promise<number> {
  const args = parseArgs(argv);
  if (!args) {
    console.error(USAGE);
    return 2;
  }
  const config = resolveConfig({ maxSize: args.maxSize, overlap: args.overlap });
  if (!config) {
    console.error(
      `Chunking not run: invalid_config. --max-size is ${SIZE.min} to ${SIZE.max};` +
        " --overlap is at most a quarter of it.",
    );
    return 2;
  }
  try {
    const started = performance.now();
    const report = await ingest(await approvedPath(args.manifest, projectRoot));
    const run = chunkReport(report, { config });
    console.log(formatRun(run, Math.round(performance.now() - started), args.showText));
    const peak = Math.round(process.resourceUsage().maxRSS / 1024);
    console.log(`peak process memory: ${peak} MiB (includes the command's own loader)`);
    return run.entries.some((entry) => entry.status === "failed") ? 1 : 0;
  } catch (error) {
    // Codes only: other error messages can quote document text.
    const known = error instanceof IngestError || error instanceof IntegrityError;
    console.error(`Chunking not run: ${known ? error.code : "processing_failed"}. Nothing was released.`);
    return 2;
  }
}
