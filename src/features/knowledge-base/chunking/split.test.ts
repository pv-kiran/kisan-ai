// @vitest-environment node
import { describe, expect, it } from "vitest";

import { count, expectInvariants, plan, split } from "./test-support";

const boundaries = (text: string, settings: Parameters<typeof plan>[1]) =>
  plan(text, settings).map((chunk) => chunk.boundary);

describe("sizes", () => {
  it.each(["", "   ", "\n\n", "\u00A0 \t"])("makes no chunk from %j", (text) => {
    expect(plan(text, { maxSize: 20 })).toEqual([]);
  });

  it.each([19, 20])("keeps %i graphemes whole when the limit is 20", (length) => {
    const text = "abc ".repeat(5).slice(0, length - 1) + "z";
    expect(split(text, { maxSize: 20 })).toEqual([text]);
  });

  it("splits one grapheme above the limit", () => {
    expect(split("aaaa bbbb cccc dddd e", { maxSize: 20 })).toEqual(["aaaa bbbb cccc dddd", "e"]);
  });
});

describe("boundary order", () => {
  it("keeps whole paragraphs that fit", () => {
    const text = "One two three.\n\nFour five six.\n\nSeven eight.";
    expect(split(text, { maxSize: 32 })).toEqual(["One two three.\n\nFour five six.", "Seven eight."]);
    expect(boundaries(text, { maxSize: 32 })).toEqual(["blank_line", "unit_end"]);
  });

  it("does not divide a paragraph that fits in order to fill the chunk before it", () => {
    const text = "Short.\n\nSecond paragraph. It has two sentences.";
    expect(split(text, { maxSize: 40 })).toEqual(["Short.", "Second paragraph. It has two sentences."]);
  });

  it("uses lines, then sentences, then spaces", () => {
    expect(boundaries("alpha beta\ngamma delta", { maxSize: 12 })).toEqual(["line", "unit_end"]);
    expect(split("Alpha beta. Gamma delta.", { maxSize: 14 })).toEqual(["Alpha beta.", "Gamma delta."]);
    expect(boundaries("Alpha beta. Gamma delta.", { maxSize: 14 })).toEqual(["sentence", "unit_end"]);
    expect(split("alpha beta gamma delta", { maxSize: 12 })).toEqual(["alpha beta", "gamma delta"]);
    expect(boundaries("alpha beta gamma delta", { maxSize: 12 })).toEqual(["whitespace", "unit_end"]);
  });

  it("prefers sentences to wrapped lines in a PDF, and lines elsewhere", () => {
    const text = "Aaa bbb. Ccc\nddd eee.";
    expect(split(text, { maxSize: 14, format: "pdf" })).toEqual(["Aaa bbb.", "Ccc\nddd eee."]);
    expect(split(text, { maxSize: 14, format: "txt" })).toEqual(["Aaa bbb. Ccc", "ddd eee."]);
  });

  it("ends Hindi sentences at a danda, with or without a space", () => {
    expect(split("किसान पात्र हैं। कर दाता नहीं।", { maxSize: 14 })).toEqual(["किसान पात्र हैं।", "कर दाता नहीं।"]);
    expect(split("किसान पात्र हैं।कर दाता नहीं।", { maxSize: 14 })).toEqual(["किसान पात्र हैं।", "कर दाता नहीं।"]);
  });

  it("does not cut a URL at its question mark", () => {
    const text = "See https://example.invalid/a.b?x=1 now";
    expect(split(text, { maxSize: 36 })).toEqual(["See https://example.invalid/a.b?x=1", "now"]);
  });

  it("does not split at a no-break space", () => {
    expect(split("pay Rs.\u00A06,000 now", { maxSize: 10 })).toEqual(["pay", "Rs.\u00A06,000", "now"]);
  });
});

describe("whitespace and offsets", () => {
  it("keeps the indentation of lines, including the first", () => {
    const text = "    first line here\n    second line here";
    expect(split(text, { maxSize: 22 })).toEqual(["    first line here", "    second line here"]);
    expect(split("Form:\n\n  a  =  1\n      b = 2", { maxSize: 14 })).toEqual([
      "Form:",
      "  a  =  1",
      "      b = 2",
    ]);
  });

  it("gives repeated paragraphs their own offsets", () => {
    const text = "Same words.\n\nSame words.\n\nSame words.";
    expect(plan(text, { maxSize: 12 }).map((c) => [c.start, c.end])).toEqual([
      [0, 11],
      [13, 24],
      [26, 37],
    ]);
  });

  it("leaves a huge interior gap out without emitting an empty chunk", () => {
    const text = `start${" ".repeat(500)}end`;
    expect(split(text, { maxSize: 20, overlap: 5 })).toEqual(["start", "end"]);
    expectInvariants(text, { maxSize: 20, overlap: 5 });
  });
});

describe("overlap", () => {
  const text = "One two. Three four. Five six. Seven eight.";

  it("repeats the last sentence within the target", () => {
    const chunks = plan(text, { maxSize: 22, overlap: 12 });
    expect(chunks.map((c) => text.slice(c.start, c.end))).toEqual([
      "One two. Three four.",
      "Three four. Five six.",
      "Five six. Seven eight.",
    ]);
    expect(chunks.map((c) => c.overlapPrevious)).toEqual([0, 11, 9]);
  });

  it("can be zero", () => {
    expect(split(text, { maxSize: 22 })).toEqual(["One two. Three four.", "Five six. Seven eight."]);
  });

  it("falls back to words, and reports what was achieved", () => {
    const chunks = expectInvariants("aaaa bbbb cccc dddd eeee", { maxSize: 14, overlap: 6 });
    expect(chunks.map((c) => c.overlapPrevious)).toEqual([0, 4]);
  });

  it("is reduced when the next piece would otherwise not fit", () => {
    const source = "aa bb cc dd ee\n\nffffffffffff";
    const chunks = expectInvariants(source, { maxSize: 18, overlap: 8 });
    expect(chunks.map((c) => source.slice(c.start, c.end))).toEqual(["aa bb cc dd ee", "ee\n\nffffffffffff"]);
  });

  it("is dropped when the next piece needs the whole chunk", () => {
    const source = "aa bb cc dd ee\n\nffffffffffffffffff";
    const chunks = expectInvariants(source, { maxSize: 18, overlap: 8 });
    expect(chunks.map((c) => c.overlapPrevious)).toEqual([0, 0]);
  });

  it("uses graphemes for text without any separator", () => {
    const chunks = expectInvariants("a".repeat(50), { maxSize: 20, overlap: 5 });
    expect(chunks.map((c) => [c.start, c.end, c.overlapPrevious, c.boundary])).toEqual([
      [0, 15, 0, "grapheme"],
      [10, 30, 5, "grapheme"],
      [25, 45, 5, "grapheme"],
      [40, 50, 5, "unit_end"],
    ]);
  });
});

describe("headings in HTML", () => {
  const html = { format: "html" } as const;

  it("moves a heading to the chunk that holds its text", () => {
    const text = "Intro words here.\n\n## Rules\n\nPay nothing.";
    expect(split(text, { ...html, maxSize: 30 })).toEqual(["Intro words here.", "## Rules\n\nPay nothing."]);
    expect(split(text, { maxSize: 30 })).toEqual(["Intro words here.\n\n## Rules", "Pay nothing."]);
  });

  it("leaves the heading where it is when heading and text do not fit together", () => {
    const text = "Intro.\n\n## Rules\n\nThis paragraph is long enough.";
    expect(split(text, { ...html, maxSize: 30 })).toEqual(["Intro.\n\n## Rules", "This paragraph is long enough."]);
  });

  it("shrinks the overlap so that a heading keeps its text", () => {
    const text = "aa bb cc dd.\n\n## H\n\nbody text here.";
    const chunks = expectInvariants(text, { ...html, maxSize: 24, overlap: 6 });
    expect(chunks.map((c) => text.slice(c.start, c.end))).toEqual(["aa bb cc dd.", "## H\n\nbody text here."]);
  });

  it("handles a unit that is only a heading, or a heading longer than a chunk", () => {
    expect(split("## Only", { ...html, maxSize: 20 })).toEqual(["## Only"]);
    const long = `## ${"word ".repeat(20).trim()}`;
    expectInvariants(long, { ...html, maxSize: 20, overlap: 5 });
    expectInvariants(`${long}\n\n## Next\n\nText.`, { ...html, maxSize: 20, overlap: 5 });
  });
});

describe("Unicode", () => {
  it.each([
    ["Malayalam", "കൃഷി സഹായ പദ്ധതി അവന്\u200D ക്ഷ ".repeat(8)],
    ["Hindi", "क्षत्रिय स्त्री किसान क्\u200Dष क्\u200Cष ".repeat(8)],
    ["emoji", "👨‍👩‍👧🇮🇳👍🏽".repeat(30)],
    ["supplementary", "𝔸𝔹𝔻 𝔼𝔽".repeat(30)],
    ["mixed", "PM-KISAN പദ്ധതി for किसान ₹6,000. ".repeat(8)],
  ])("never cuts inside a %s grapheme", (_name, text) => {
    for (const maxSize of [1, 3, 7, 20]) {
      expectInvariants(text.normalize("NFC"), { maxSize, overlap: Math.floor(maxSize / 4) });
    }
  });

  it("ignores a structural boundary inside a grapheme", () => {
    // A space followed by a combining mark is one grapheme, so there is no boundary after it.
    const text = "aaaa \u0301bbbb";
    expect(split(text, { maxSize: 6 })).toEqual(["aaaa \u0301b", "bbb"]);
    expect(boundaries(text, { maxSize: 6 })).toEqual(["grapheme", "unit_end"]);
  });

  it("applies the UTF-16 ceiling to graphemes that are each within it", () => {
    const cluster = "a" + "\u0301".repeat(30); // 31 UTF-16 units, one grapheme
    const text = cluster.repeat(10);
    const chunks = expectInvariants(text, { maxSize: 100, ceiling: 100 });
    expect(chunks.map((c) => c.length)).toEqual([3, 3, 3, 1]);
    expect(count(text)).toBeLessThan(100); // the grapheme limit alone would keep it whole
  });

  it.each(["a" + "\u200D".repeat(200), "ok words " + "a" + "\u200D".repeat(200)])(
    "fails rather than cut or drop an oversized grapheme",
    (text) => {
      expect(() => plan(text, { maxSize: 20 })).toThrow("oversized_grapheme");
    },
  );
});

// Worked out from the text alone: the first thing in it that no chunk can hold.
function expectedFailure(text: string, maxSize: number): string | undefined {
  const ceiling = maxSize * 8;
  let indentation = { graphemes: 0, units: 0 };
  let atLineStart = true;
  for (const { segment } of new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)) {
    if (segment === "\n") {
      indentation = { graphemes: 0, units: 0 };
      atLineStart = true;
    } else if (atLineStart && /^[ \t\u00A0]+$/.test(segment)) {
      indentation = { graphemes: indentation.graphemes + 1, units: indentation.units + segment.length };
    } else {
      if (segment.length > ceiling) return "oversized_grapheme";
      const indented = atLineStart && indentation.graphemes > 0;
      if (indented && (indentation.graphemes + 1 > maxSize || indentation.units + segment.length > ceiling)) {
        return "oversized_indentation";
      }
      atLineStart = false;
    }
  }
  return undefined;
}

describe("seeded random input", () => {
  const parts = [
    "a", "bc", "def", " ", " ", "  ", "\n", "\n\n", ". ", "। ", "?", "\u00A0", "\t", "# ", "## ",
    "കൃ", "ഷി", "ക്ഷ", "क्ष", "त्रि", "\u200D", "\u0301", "😀", "👨‍👩‍👧", "𝔸", "₹6,000",
    "\n    ", "\n\t", `\n${" ".repeat(20)}`,
    "\u0D4E ", "\u0600 ", "\u0600\u00A0", "\u00A0 ", " \u00A0".repeat(12), "\n\u00A0\t ", "क्\u200Dष",
  ];
  // Rare: one long grapheme, or indentation longer than most sizes used here.
  const rare = ["a" + "\u200D".repeat(200), `\n${" ".repeat(50)}x`];

  it("fails exactly when predicted, and otherwise keeps every invariant", () => {
    let seed = 20261231;
    const random = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const outcomes = new Map<string, number>();
    for (let round = 0; round < 600; round++) {
      const text = Array.from({ length: random(120) }, () =>
        random(150) === 0 ? rare[random(rare.length)] : parts[random(parts.length)],
      ).join("");
      const maxSize = 8 + random(60);
      const settings = {
        maxSize,
        overlap: random(Math.floor(maxSize / 4) + 1),
        format: (["txt", "html", "pdf", "json"] as const)[random(4)],
      };
      const failure = expectedFailure(text, maxSize);
      const context = JSON.stringify({ round, text, settings });
      if (failure) expect(() => plan(text, settings), context).toThrow(failure);
      else expect(expectInvariants(text, settings), context).toEqual(plan(text, settings));
      outcomes.set(failure ?? "chunked", (outcomes.get(failure ?? "chunked") ?? 0) + 1);
    }
    // Both kinds of failure occur, and most rounds succeed.
    expect(outcomes.get("chunked")).toBeGreaterThan(400);
    expect(outcomes.get("oversized_grapheme")).toBeGreaterThan(5);
    expect(outcomes.get("oversized_indentation")).toBeGreaterThan(5);
  });
});
