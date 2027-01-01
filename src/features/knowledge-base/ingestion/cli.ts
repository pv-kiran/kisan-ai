import path from "node:path";

import type { EntryResult, IngestReport } from "./contracts";
import { IngestError } from "./errors";
import { ingest } from "./ingest";
import { assertLocalPath } from "./local-path";
import { isInside, resolveInside } from "./source-file";

// The command only reads manifests that a developer put in one of these folders.
const APPROVED = ["data/corpus", "tests/fixtures/ingestion"];
const USAGE = "Usage: npm run ingest -- <manifest.json> [--show-text <documentId>]";

// The manifest must be below an approved folder by its own name, with no link or junction
// anywhere from the project root down. Returns the checked real path.
export async function approvedPath(manifest: string, projectRoot: string): Promise<string> {
  assertLocalPath(manifest);
  const file = path.resolve(projectRoot, manifest);
  for (const folder of APPROVED) {
    const base = path.join(projectRoot, folder);
    if (!isInside(base, file)) continue;
    const root = await resolveInside(projectRoot, folder);
    return resolveInside(root, path.relative(base, file));
  }
  throw new IngestError("path_not_allowed");
}

// Keeps terminal escape and direction-override characters in a document from acting.
export const printable = (text: string) =>
  text.replace(/(?![\n\t\u200C\u200D])[\p{Cc}\p{Cf}]/gu, "?");

function summary(entry: EntryResult): string {
  const head = `[${entry.index}] ${entry.documentId ?? "(invalid entry)"}: ${entry.status}`;
  if (entry.status === "failed") return `${head} (${entry.code})`;
  const codePoints = entry.units.reduce((sum, unit) => sum + unit.codePoints, 0);
  const details = [
    `${entry.units.length} unit(s)`,
    `${codePoints} code points`,
    `version ${entry.versionId.slice(0, 12)}`,
    `metadata ${entry.metadataSha256.slice(0, 12)}`,
    `content ${entry.contentSha256.slice(0, 12)}`,
  ];
  if (entry.status === "duplicate") details.push(`of [${entry.duplicateOf}]`);
  else {
    if (entry.reasons.length) details.push(`reasons: ${entry.reasons.join(", ")}`);
    if (entry.sameContentAs.length) details.push(`same text as [${entry.sameContentAs}]`);
  }
  const empty = entry.units.filter((unit) => unit.page && unit.codePoints === 0);
  const noted = entry.units.filter((unit) => unit.page && unit.notes.length);
  if (noted.length) {
    details.push(noted.map((unit) => `page ${unit.page}: ${unit.notes.join(", ")}`).join("; "));
  }
  if (empty.length) details.push(`empty pages: ${empty.map((unit) => unit.page).join(", ")}`);
  return `${head}\n    ${details.join(" | ")}`;
}

// Default output has no document text. --show-text is for checking extraction by eye.
export function formatReport(report: IngestReport, showText?: string): string {
  const lines = report.entries.map(summary);
  const counts = Map.groupBy(report.entries, (entry) => entry.status);
  lines.push(
    `${report.entries.length} entries: ` +
      [...counts].map(([status, list]) => `${list.length} ${status}`).join(", ") +
      `; ${report.bytesRead} bytes read; all content is unreviewed`,
  );
  if (showText !== undefined) {
    for (const entry of report.entries) {
      if (entry.documentId !== showText || !("documents" in entry)) continue;
      for (const { pageContent, metadata } of entry.documents) {
        const record = metadata.recordPointer && `${metadata.recordPointer} (${metadata.recordId})`;
        const place = metadata.page ? `page ${metadata.page}` : (record ?? "file");
        lines.push(printable(`--- [${entry.index}] ${place} ---`), printable(pageContent));
      }
    }
  }
  return lines.join("\n");
}

export async function main(args: string[], projectRoot: string): Promise<number> {
  const [manifest, flag, documentId, ...rest] = args;
  const validFlag = flag === undefined || (flag === "--show-text" && documentId !== undefined);
  if (!manifest || !validFlag || rest.length) {
    console.error(USAGE);
    return 2;
  }
  try {
    const file = await approvedPath(manifest, projectRoot);
    const report = await ingest(file);
    console.log(formatReport(report, documentId));
    const peak = Math.round(process.resourceUsage().maxRSS / 1024);
    console.log(`peak process memory: ${peak} MiB (includes the command's own loader)`);
    return report.entries.some((entry) => entry.status === "failed") ? 1 : 0;
  } catch (error) {
    if (!(error instanceof IngestError)) throw error;
    console.error(`Ingestion not run: ${error.code}. Manifests go in ${APPROVED.join(" or ")}.`);
    return 2;
  }
}
