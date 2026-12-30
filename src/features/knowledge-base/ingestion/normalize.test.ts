// @vitest-environment node
import { describe, expect, it } from "vitest";

import { codePointLength, normalizeText } from "./normalize";

function clean(text: string): string {
  const result = normalizeText(text);
  if (result.excessiveMarks) throw new Error("unexpectedly rejected");
  return result.text;
}

describe("normalizeText", () => {
  it("unifies line endings and blank lines, keeping indentation and inner spaces", () => {
    expect(clean("\uFEFF\n  - item  one \r\n\r\n\r\n\r\n2.  two\t\r")).toBe(
      "  - item  one\n\n2.  two",
    );
  });

  it("composes to NFC without compatibility folding", () => {
    expect(clean("e\u0301 ① ½ ﬁ")).toBe("é ① ½ ﬁ");
    expect(clean("\u0D46\u0D3E".padStart(3, "\u0D15"))).toBe("\u0D15\u0D4A");
  });

  it("keeps amounts, dates, negation, identifiers and hyphenated line ends", () => {
    const text = "Not eligible: ₹6,000.50 on 01-12-2026 (PM-KISAN/2026/07) co-\noperative";
    expect(clean(text)).toBe(text);
  });

  it.each([
    "a \r\n \r\n\r\n b ",
    "e\u0007\u0301",
    " \n\n x \u00A0\n",
    "क\u093C ড় \u0958",
    "\uFEFF\uFEFFx",
    "\n \n \n",
  ])("is idempotent for %j", (input) => {
    expect(clean(clean(input))).toBe(clean(input));
  });
});

describe("codePointLength", () => {
  it("counts astral characters once", () => {
    expect(codePointLength("a😀ക")).toBe(3);
  });
});
