// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";

import { afterEach, describe, expect, it, vi } from "vitest";

import { LIMITS, PARSER_VERSIONS } from "./limits";
import { runParser } from "./run-parser";

const workerUrl = (name: string) =>
  pathToFileURL(path.resolve("tests/fixtures/ingestion/workers", name));
const html = { kind: "html", html: "<p>x</p>" } as const;

afterEach(() => vi.restoreAllMocks());

describe("parser worker", () => {
  it("is really stopped at the deadline", async () => {
    const shared = new SharedArrayBuffer(4);
    const counter = new Int32Array(shared);
    const terminate = vi.spyOn(Worker.prototype, "terminate");
    await expect(
      runParser(html, { workerUrl: workerUrl("spin.mjs"), workerData: { shared }, timeoutMs: 1_000 }),
    ).rejects.toThrow("parse_timeout");

    const afterTimeout = Atomics.load(counter, 0);
    expect(afterTimeout).toBeGreaterThan(0); // it was running
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(Atomics.load(counter, 0)).toBe(afterTimeout); // and it no longer is
    expect(terminate).toHaveBeenCalledOnce();
  });

  it("fails one parse, not the process, when the worker heap is full", async () => {
    await expect(
      runParser(html, { workerUrl: workerUrl("hog.mjs"), heapMb: 32 }),
    ).rejects.toThrow("parser_out_of_memory");
  });

  it("rejects a reply that does not match the contract", async () => {
    await expect(runParser(html, { workerUrl: workerUrl("bad-reply.mjs") })).rejects.toThrow(
      "parse_failed",
    );
  });

  it("cleans up after success and after failure", async () => {
    const terminate = vi.spyOn(Worker.prototype, "terminate");
    await expect(runParser(html)).resolves.toMatchObject({ units: [{ text: "x" }] });
    await expect(runParser({ kind: "pdf", bytes: new Uint8Array([1]) })).rejects.toThrow();
    expect(terminate).toHaveBeenCalledTimes(2);
  });

  // Called directly, so that the later check on the main thread cannot hide a missing one.
  it("enforces the text limit inside the parser", async () => {
    const paragraph = (length: number) => ({ kind: "html", html: `<p>${"a".repeat(length)}</p>` }) as const;
    await expect(runParser(paragraph(LIMITS.codePoints + 1))).rejects.toThrow("content_too_large");
    // body and p each add a line break before and after, which count.
    await expect(runParser(paragraph(LIMITS.codePoints - 4))).resolves.toBeDefined();
  });

  it("records the installed parser versions", () => {
    const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
    expect(PARSER_VERSIONS.pdf).toContain(`pdfjs-dist@${dependencies["pdfjs-dist"]}`);
    expect(PARSER_VERSIONS.html).toContain(`parse5@${dependencies.parse5}`);
  });
});
