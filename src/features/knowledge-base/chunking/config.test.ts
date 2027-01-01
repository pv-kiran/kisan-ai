// @vitest-environment node
import { describe, expect, it } from "vitest";

import { chunkingFingerprint, resolveConfig, runtimeIdentity, SEGMENTER_LOCALE } from "./config";
import { graphemeMeasure, indexGraphemes } from "./measure";
import { config, count, RUNTIME } from "./test-support";

describe("configuration", () => {
  it("defaults to 800 graphemes with a tenth of overlap", () => {
    expect(resolveConfig()).toEqual({ unit: "graphemes", maxSize: 800, overlap: 80, utf16Ceiling: 6400 });
    expect(resolveConfig({ maxSize: 100 })).toMatchObject({ overlap: 10, utf16Ceiling: 800 });
    expect(resolveConfig({ maxSize: undefined, overlap: undefined })).toEqual(resolveConfig());
  });

  it.each([
    { maxSize: 100, overlap: 25 },
    { maxSize: 4000, overlap: 1000 },
    { maxSize: 101, overlap: 0 },
  ])("accepts %j", (input) => {
    expect(resolveConfig(input)).toMatchObject(input);
  });

  it.each([
    { maxSize: 99 },
    { maxSize: 4001 },
    { maxSize: 0 },
    { maxSize: -100 },
    { maxSize: 100.5 },
    { maxSize: Number.NaN },
    { maxSize: Number.POSITIVE_INFINITY },
    { maxSize: "800" },
    { overlap: -1 },
    { overlap: 1.5 },
    { overlap: Number.NaN },
    { maxSize: 100, overlap: 26 },
    { overlap: 201 },
    { unit: "tokens" },
    { utf16Ceiling: 1_000_000 },
  ])("rejects %j", (input) => {
    expect(resolveConfig(input)).toBeUndefined();
  });
});

describe("runtime identity and fingerprint", () => {
  it("records the locales the segmenters actually use", () => {
    const runtime = runtimeIdentity();
    expect(runtime).toMatchObject({ graphemeLocale: SEGMENTER_LOCALE, sentenceLocale: SEGMENTER_LOCALE });
    expect(runtime.icu).toBe(process.versions.icu);
    expect(runtime.unicode).toBe(process.versions.unicode);
  });

  const fingerprint = chunkingFingerprint(config(), RUNTIME, "graphemes/1");

  it("is stable for the same inputs", () => {
    expect(chunkingFingerprint(config(), { ...RUNTIME }, "graphemes/1")).toBe(fingerprint);
  });

  it.each(Object.keys(RUNTIME))("changes with the runtime's %s", (key) => {
    const changed = { ...RUNTIME, [key]: "other" };
    expect(chunkingFingerprint(config(), changed, "graphemes/1")).not.toBe(fingerprint);
  });

  it.each([{ maxSize: 801 }, { overlap: 79 }, { utf16Ceiling: 1 }, { unit: "other" }])(
    "changes with %j",
    (change) => {
      const changed = { ...config(), ...change } as ReturnType<typeof config>;
      expect(chunkingFingerprint(changed, RUNTIME, "graphemes/1")).not.toBe(fingerprint);
    },
  );

  it("changes with the measure", () => {
    expect(chunkingFingerprint(config(), RUNTIME, "graphemes/2")).not.toBe(fingerprint);
  });
});

describe("grapheme measurement", () => {
  it.each(["plain", "कृषि क्ष", "കൃഷി അവന്\u200D", "👨‍👩‍👧 𝔸"])("counts %j from one index", (text) => {
    const index = indexGraphemes(text, new Intl.Segmenter("en", { granularity: "grapheme" }));
    expect(graphemeMeasure(index).length(0, text.length)).toBe(count(text));
    expect(index.isBoundary(0) && index.isBoundary(text.length)).toBe(true);
  });

  it("knows positions inside a surrogate pair are not boundaries", () => {
    const index = indexGraphemes("😀a", new Intl.Segmenter("en", { granularity: "grapheme" }));
    expect([0, 1, 2, 3, 4].map((at) => index.isBoundary(at))).toEqual([true, false, true, true, false]);
  });
});
