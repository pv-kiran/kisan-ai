// @vitest-environment node
// A lone surrogate in declared metadata keeps its own hash, because JSON.stringify escapes it,
// but it would be altered by any later UTF-8 write. It is refused instead.
import { describe, expect, it } from "vitest";

import { documentsForChunking } from "./ingest";
import { entry, run } from "./test-support";

describe("declared metadata", () => {
  it.each([
    ["issuingAuthority", "Dept \ud800"],
    ["issuingAuthority", "\udc00 Dept"],
    ["sourceRef", "https://example.invalid/\ud800"],
    ["sourceRef", "https://example.invalid/a?q=\udbff"],
    ["documentId", "doc-\ud800"],
    ["schemeCode", "SYN-\ud800"],
    ["publishedOn", "2026-01-0\ud800"],
  ])("refuses ill-formed %s: %j", async (field, value) => {
    const report = await run({ "a.txt": "Text." }, [entry("a.txt", { [field]: value })]);
    expect(report.entries[0]).toMatchObject({ status: "failed", code: "metadata_invalid" });
    expect(documentsForChunking(report)).toEqual([]);
  });

  it.each([
    ["issuingAuthority", "കൃഷി വകുപ്പ് / कृषि विभाग 𝔸 😀 Dept\u200D"],
    ["sourceRef", "https://example.invalid/കൃഷി?q=किसान&e=😀"],
  ])("keeps valid %s unchanged", async (field, value) => {
    const report = await run({ "a.txt": "Text." }, [entry("a.txt", { [field]: value })]);
    expect(documentsForChunking(report)[0]?.metadata).toMatchObject({ [field]: value });
  });
});
