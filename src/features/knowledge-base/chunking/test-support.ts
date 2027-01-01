// Shared by the chunking tests. The invariant checker segments the text itself, so that it does
// not rely on the index or the trimming of the code under test.
import { expect } from "vitest";

import type { Format } from "../ingestion/limits";
import type { ChunkRun } from "./chunk";
import { resolveConfig, type ChunkingConfig } from "./config";
import { graphemeMeasure, indexGraphemes } from "./measure";
import { splitUnit, type PlannedChunk } from "./split";

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

export const count = (text: string) => [...graphemes.segment(text)].length;

export type Settings = { maxSize: number; overlap?: number; format?: Format; ceiling?: number };

// Sizes below the configurable minimum keep the examples readable.
export function configFor({ maxSize, overlap = 0, ceiling }: Settings): ChunkingConfig {
  return { unit: "graphemes", maxSize, overlap, utf16Ceiling: ceiling ?? maxSize * 8 };
}

export function plan(text: string, settings: Settings): PlannedChunk[] {
  const index = indexGraphemes(text, graphemes);
  return [
    ...splitUnit({
      format: settings.format ?? "txt",
      config: configFor(settings),
      index,
      measure: graphemeMeasure(index),
      sentences,
    }),
  ];
}

export const split = (text: string, settings: Settings) =>
  plan(text, settings).map((chunk) => text.slice(chunk.start, chunk.end));

export function expectInvariants(text: string, settings: Settings): PlannedChunk[] {
  const chunks = plan(text, settings);
  const config = configFor(settings);
  const boundaries = new Set([...graphemes.segment(text)].map((s) => s.index).concat(text.length));
  const blank = (part: string) => /^[ \t\n\u00A0]*$/.test(part);
  let previous = { start: -1, end: 0 };
  for (const chunk of chunks) {
    const content = text.slice(chunk.start, chunk.end);
    expect(boundaries.has(chunk.start) && boundaries.has(chunk.end)).toBe(true);
    // Indentation is never cut off: what precedes a chunk on its line is not only spacing.
    const linePrefix = text.slice(text.lastIndexOf("\n", chunk.start - 1) + 1, chunk.start);
    expect(chunk.start === 0 ? "" : linePrefix).not.toMatch(/^[ \t\u00A0]+$/);
    expect(chunk.length).toBe(count(content));
    expect(chunk.length).toBeLessThanOrEqual(config.maxSize);
    expect(content.length).toBeLessThanOrEqual(config.utf16Ceiling);
    expect(chunk.start).toBeGreaterThan(previous.start);
    expect(chunk.end).toBeGreaterThan(previous.end);
    expect(blank(text.slice(Math.max(chunk.start, previous.end), chunk.end))).toBe(false);
    expect(blank(text.slice(previous.end, Math.max(previous.end, chunk.start)))).toBe(true);
    const shared = chunk.start < previous.end ? count(text.slice(chunk.start, previous.end)) : 0;
    expect(chunk.overlapPrevious).toBe(shared);
    expect(shared).toBeLessThanOrEqual(config.overlap);
    previous = chunk;
  }
  expect(blank(text.slice(previous.end))).toBe(true);
  return chunks;
}

export const FIXTURES = "tests/fixtures/ingestion/manifest.json";
// Fixed, so that recorded identities do not depend on the machine.
export const RUNTIME = {
  icu: "test-icu",
  unicode: "test-unicode",
  requestedLocale: "en",
  graphemeLocale: "en",
  sentenceLocale: "en",
};

export const chunked = (run: ChunkRun) =>
  run.entries.flatMap((entry) => (entry.status === "chunked" ? entry.chunks : []));
export const outcomes = (run: ChunkRun) =>
  run.entries.map((entry) =>
    entry.status === "failed" ? entry.code : entry.status === "skipped" ? entry.reason : entry.status,
  );

export function config(input: { maxSize?: number; overlap?: number } = {}): ChunkingConfig {
  const resolved = resolveConfig(input);
  if (!resolved) throw new Error("invalid test config");
  return resolved;
}
