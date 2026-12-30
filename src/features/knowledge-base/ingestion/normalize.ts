import type { ReviewReason } from "./contracts";
import { LIMITS } from "./limits";

// C0 and C1 controls except tab and newline. Format characters such as the zero-width joiners
// used by Malayalam and Hindi are not controls and are kept.
const CONTROLS = /[\u0000-\u0008\u000B\u000E-\u001F\u007F-\u009F]/g;

// A loop, not /[ \t\u00A0]+$/gm: that pattern is retried from every position of a long run
// that is followed by other text, which takes quadratic time.
function trimLineEnd(line: string): string {
  let end = line.length;
  while (end > 0 && " \t\u00A0".includes(line.charAt(end - 1))) end--;
  return line.slice(0, end);
}

const MARK = /\p{M}/u;

// NFC sorts each run of combining marks, in time that grows with the square of its length. One
// pass, so that such a run is found without paying for it.
export function hasExcessiveMarks(text: string): boolean {
  let run = 0;
  for (const character of text) {
    run = MARK.test(character) ? run + 1 : 0;
    if (run > LIMITS.combiningMarkRun) return true;
  }
  return false;
}

export type Normalized =
  | { excessiveMarks: false; text: string; removedControls: boolean }
  // Not normalized and not altered. Ingestion reports only its length and hash; a person reviews
  // it in the source file.
  | { excessiveMarks: true };

// Conservative and idempotent. NFC, not NFKC: superscripts and fractions keep their meaning.
export function normalizeText(input: string): Normalized {
  const unified = input
    .replace(/\uFEFF/g, "") // a byte-order mark has no meaning inside text either
    // Vertical tab and next-line separate words, so they become line breaks, not nothing.
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, "\n");
  // Controls go first, so that NFC sees the characters that end up next to each other.
  const stripped = unified.replace(CONTROLS, "");
  // Checked on what NFC would receive: removing a control can join two runs.
  if (hasExcessiveMarks(stripped)) return { excessiveMarks: true };
  const text = stripped
    .normalize("NFC")
    .split("\n")
    .map(trimLineEnd)
    .join("\n")
    // Runs of at most two remain after the first replacement, so the second stays linear.
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");
  return { excessiveMarks: false, text, removedControls: stripped !== unified };
}

const SCRIPTS = {
  en: { letter: /(?=\p{L})\p{Script=Latin}/gu, minShare: 0.5 },
  ml: { letter: /(?=\p{L})\p{Script=Malayalam}/gu, minShare: 0.2 },
  hi: { letter: /(?=\p{L})\p{Script=Devanagari}/gu, minShare: 0.2 },
} as const;

// A vowel sign or virama with no letter before it usually means broken PDF extraction.
const ORPHAN_MARK = /(?:^|[\s(])(?=\p{M})[\p{Script=Malayalam}\p{Script=Devanagari}]/u;

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

// Signals for a human to check. Passing them does not show that the text is correct.
export function qualityReasons(
  units: string[],
  language: "en" | "ml" | "hi" | "mixed",
): ReviewReason[] {
  const all = units.join("\n");
  const reasons: ReviewReason[] = [];
  if (all.includes("\uFFFD")) reasons.push("replacement_characters");
  if (/\p{Co}/u.test(all)) reasons.push("private_use_characters");
  if (ORPHAN_MARK.test(all)) reasons.push("misplaced_vowel_signs");

  // Mixed documents are legitimate and have no expected script.
  if (language !== "mixed") {
    const { letter, minShare } = SCRIPTS[language];
    const low = (text: string, minLetters: number) => {
      const letters = count(text, /\p{L}/gu);
      return letters >= minLetters && count(text, letter) / letters < minShare;
    };
    // The whole document, then long units, so one garbled page is not averaged away.
    if (low(all, 1) || units.some((unit) => low(unit, 50))) reasons.push("script_mismatch");
  }
  return reasons;
}

export function codePointLength(text: string): number {
  let length = 0;
  for (let i = 0; i < text.length; i++, length++) {
    if (text.codePointAt(i)! > 0xffff) i++; // the index is in range, so a code point exists
  }
  return length;
}
