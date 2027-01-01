// @vitest-environment node
// Line starts are found in one pass. Text alternating spaces and no-break spaces made the
// earlier backward search quadratic. The work is counted, not timed.
import { describe, expect, it, vi } from "vitest";

import { expectInvariants, plan, split } from "./test-support";

const NBSP = "\u00A0";

function charReads(text: string): number {
  const spy = vi.spyOn(String.prototype, "charAt");
  try {
    plan(text, { maxSize: 100, overlap: 10 });
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}

describe("boundary scanning work", () => {
  it.each([
    ["alternating spaces and no-break spaces", (n: number) => `a${` ${NBSP}`.repeat(n)}b`],
    ["the same after a line break", (n: number) => `a\nb${` ${NBSP}`.repeat(n)}c`],
    ["alternating tabs and no-break spaces", (n: number) => `a${`\t${NBSP}`.repeat(n)}b`],
    ["many indented lines", (n: number) => `${` ${NBSP}\tword\n`.repeat(n / 2)}end`],
  ])("grows in proportion to the text: %s", (_name, build) => {
    const [small, large] = [build(1000), build(2000)];
    const reads = charReads(large);
    expect(reads).toBeLessThan(20 * large.length);
    expect(reads / charReads(small)).toBeLessThan(2.5);
  });
});

describe("indentation next to alternating whitespace", () => {
  const indent = ` ${NBSP}\t`.repeat(10);

  it("stays whole at the start of a unit and after a line break", () => {
    expect(split(`${indent}word`, { maxSize: 40 })).toEqual([`${indent}word`]);
    expect(split(`${"x".repeat(30)}\n${indent}word`, { maxSize: 40 })).toEqual(["x".repeat(30), `${indent}word`]);
  });

  it("fails when it cannot fit", () => {
    expect(() => plan(`a\n${` ${NBSP}`.repeat(50)}word`, { maxSize: 40 })).toThrow("oversized_indentation");
  });

  it("keeps mixed-script indented lines whole, with valid overlap", () => {
    const lines = ["കർഷകർക്ക് സഹായം.", "किसान को सहायता।", "Farmers get support."];
    const text = Array.from({ length: 12 }, (_, i) => ` ${NBSP}\t${lines[i % 3]}`).join("\n");
    for (const overlap of [0, 8]) {
      const chunks = expectInvariants(text, { maxSize: 40, overlap });
      expect(chunks.length).toBeGreaterThan(5);
      expect(chunks.every((c) => text.startsWith(` ${NBSP}\t`, text.lastIndexOf("\n", c.start) + 1))).toBe(true);
    }
  });
});
