// Splits one ingestion unit into spans of it. Nothing is joined, rewritten or searched for:
// every chunk is text.slice(start, end).
import type { Format } from "../ingestion/limits";
import type { ChunkingConfig } from "./config";
import { ChunkError, IntegrityError, type Boundary } from "./contracts";
import type { GraphemeIndex, SpanMeasure } from "./measure";

export type PlannedChunk = {
  start: number;
  end: number;
  length: number;
  overlapPrevious: number;
  boundary: Boundary;
};

// The only characters a chunk boundary may leave out, and only where they separate text: line
// breaks, blank lines and spacing inside or at the end of a line. Never a line's indentation.
export const OMITTABLE = " \t\n\u00A0";
export const hasContent = (text: string) => /[^ \t\n\u00A0]/.test(text);

const BLANK = 1;
const LINE = 2;
const SENTENCE = 4;
const WHITESPACE = 8;
const NAMES = { [BLANK]: "blank_line", [LINE]: "line", [SENTENCE]: "sentence", [WHITESPACE]: "whitespace" } as const;
type Level = keyof typeof NAMES;

// PDF line breaks are where the page wrapped, so a sentence outranks a line there.
const levelsFor = (format: Format): Level[] =>
  format === "pdf" ? [BLANK, SENTENCE, LINE, WHITESPACE] : [BLANK, LINE, SENTENCE, WHITESPACE];

const BREAKS = " \t\n"; // not the no-break space: it holds words together

// The indentation characters: omittable, but not a line break.
const INDENTATION = " \t\u00A0";

// Positions where no chunk may start or end: after the start of an indented line, up to and
// including the start of its first grapheme with text. Cutting there would shorten the
// indentation or separate it from the line.
function findIndentation(index: GraphemeIndex): Uint8Array {
  const { text } = index;
  const inside = new Uint8Array(text.length + 1);
  for (let start = 0; start < text.length; start = text.indexOf("\n", start) + 1 || text.length) {
    let first = start;
    while (first < text.length && INDENTATION.includes(text.charAt(first))) first++;
    if (first === start || first === text.length || text.charAt(first) === "\n") continue;
    // A mark can join the last space into one grapheme, which then holds the text.
    while (!index.isBoundary(first)) first--;
    inside.fill(1, start + 1, first + 1);
  }
  return inside;
}

// Marks, for every position, which kinds of boundary it is. Only allowed positions count.
function findCuts(
  index: GraphemeIndex,
  sentences: Intl.Segmenter,
  allowed: (position: number) => boolean,
): Uint8Array {
  const { text } = index;
  const cuts = new Uint8Array(text.length + 1);
  const mark = (position: number, level: Level) => {
    if (position > 0 && position < text.length && allowed(position)) {
      cuts[position] = (cuts[position] ?? 0) | level;
    }
  };
  // A cut after a line break goes to the start of the line, before its indentation. Each use
  // reads the text once, forwards: it must be asked for positions that never decrease.
  const lineStarts = () => {
    let read = 0;
    let afterBreak = -1; // set while only omittable characters follow a line break
    return (position: number) => {
      for (; read < position; read++) {
        const character = text.charAt(read);
        if (character === "\n") afterBreak = read + 1;
        else if (!OMITTABLE.includes(character)) afterBreak = -1;
      }
      return afterBreak < 0 ? position : afterBreak;
    };
  };

  const wordLine = lineStarts();
  for (let i = 1; i < text.length; i++) {
    const before = text.charAt(i - 1);
    const after = text.charAt(i);
    if (before === "\n" && after !== "\n") {
      mark(i, LINE);
      if (text.charAt(i - 2) === "\n") mark(i, BLANK);
    }
    if (BREAKS.includes(before) && !BREAKS.includes(after)) mark(wordLine(i), WHITESPACE);
  }
  // The segmenter ends a sentence at every line break, which would cut wrapped PDF lines as if
  // they were sentences. Lines are their own level, so it sees spaces instead. Same length, so
  // the positions are those of the text; chunks are still cut from the text itself.
  const sentenceLine = lineStarts();
  for (const { index: i } of sentences.segment(text.replaceAll("\n", " "))) {
    const before = text.charAt(i - 1);
    // Only after a space or a danda, so that a URL is not cut at "?".
    if (i > 0 && BREAKS.includes(before)) mark(sentenceLine(i), SENTENCE);
    else if (before === "।" || before === "॥") mark(i, SENTENCE);
  }
  return cuts;
}

type Span = { start: number; end: number };

export type SplitOptions = {
  format: Format;
  config: ChunkingConfig;
  index: GraphemeIndex;
  measure: SpanMeasure;
  sentences: Intl.Segmenter;
};

// Lazy, so that the caller can stop at a resource limit before more is produced.
export function* splitUnit(options: SplitOptions): Generator<PlannedChunk, void> {
  const { format, config, index, measure } = options;
  const { text } = index;
  const levels = levelsFor(format);
  const indented = findIndentation(index);
  const allowed = (position: number) => index.isBoundary(position) && indented[position] === 0;
  const cuts = findCuts(index, options.sentences, allowed);

  // Leaves out blank lines before a span and whitespace after it, whole graphemes at a time.
  // Indentation on the first line stays.
  function trim(start: number, end: number): Span {
    while (end > start) {
      const previous = index.position(index.ordinal(end) - 1);
      let at = previous;
      while (at < end && OMITTABLE.includes(text.charAt(at))) at++;
      if (at < end) break;
      end = previous;
    }
    let first = start;
    while (first < end && OMITTABLE.includes(text.charAt(first))) first++;
    for (let i = first - 1; i >= start; i--) {
      if (text.charAt(i) === "\n") return { start: i + 1, end };
    }
    return { start, end };
  }

  const within = (start: number, end: number) =>
    end - start <= config.utf16Ceiling && measure.length(start, end) <= config.maxSize;
  const fits = (start: number, end: number) => {
    const span = trim(start, end);
    return within(span.start, span.end);
  };
  const isEmpty = (start: number, end: number) => {
    const span = trim(start, end);
    return span.start >= span.end;
  };

  // The next position a cut may take: one grapheme on, or past a line's indentation.
  const nextAllowed = (position: number) => {
    let next = index.position(index.ordinal(position) + 1);
    while (next < text.length && !allowed(next)) next = index.position(index.ordinal(next) + 1);
    return next;
  };

  // Cuts at graphemes, leaving room for the overlap. Used only when nothing else is left.
  function* forced(start: number, end: number): Generator<Span> {
    const room = config.maxSize - config.overlap;
    for (let from = start; from < end; ) {
      // Indentation and the first grapheme after it are one step, which may use the whole size.
      const first = nextAllowed(from);
      const size = measure.length(from, first) > room ? config.maxSize : room;
      let to = from;
      while (to < end) {
        const next = nextAllowed(to);
        if (next - from > config.utf16Ceiling || measure.length(from, next) > size) break;
        to = next;
      }
      // Never cut, dropped or shortened to make it fit.
      if (to === from) {
        const last = first - index.position(index.ordinal(first) - 1);
        const indentation = INDENTATION.includes(text.charAt(from)) && last <= config.utf16Ceiling;
        throw new ChunkError(indentation ? "oversized_indentation" : "oversized_grapheme");
      }
      if (!isEmpty(from, to)) yield { start: from, end: to };
      from = to;
    }
  }

  // Spans that each fit, in order. A span that already fits is never divided further.
  function* pieces(start: number, end: number, level: number): Generator<Span> {
    if (isEmpty(start, end)) return;
    if (fits(start, end)) {
      yield { start, end };
      return;
    }
    const kind = levels[level];
    if (kind === undefined) {
      yield* forced(start, end);
      return;
    }
    let from = start;
    for (let at = start + 1; at < end; at++) {
      if (((cuts[at] ?? 0) & kind) === 0) continue;
      yield* pieces(from, at, level + 1);
      from = at;
    }
    yield* pieces(from, end, level + 1);
  }

  const source = pieces(0, text.length, 0);
  const queue: Span[] = [];
  const peek = (n: number): Span | undefined => {
    while (queue.length <= n) {
      const next = source.next();
      if (next.done) return undefined;
      queue.push(next.value);
    }
    return queue[n];
  };

  // A lone "# ..." line in HTML output. It may also be page text, so this is only a preference.
  const isHeading = (piece: Span) => {
    if (format !== "html") return false;
    const span = trim(piece.start, piece.end);
    return text.charAt(span.start) === "#" && /^#{1,6} [^\n]*$/.test(text.slice(span.start, span.end));
  };

  type Previous = Span & { boundary: Boundary };

  // Where the next chunk starts so that it repeats the end of the previous one, within the
  // target and leaving room for the new text up to `goal`.
  function overlapStart(previous: Previous, goal: Span): number | undefined {
    if (config.overlap === 0) return undefined;
    const goalEnd = trim(goal.start, goal.end).end;
    const earliest = Math.max(
      previous.start + 1,
      index.position(Math.max(0, index.ordinal(previous.end) - config.overlap)),
    );
    const tiers = [BLANK | LINE | SENTENCE, WHITESPACE];
    // Text without any separator is overlapped by graphemes, and only then.
    if (previous.boundary === "grapheme") tiers.push(0);
    for (const tier of tiers) {
      for (let at = earliest; at < previous.end; at++) {
        if (tier === 0 ? !allowed(at) : ((cuts[at] ?? 0) & tier) === 0) continue;
        const shared = trim(at, previous.end);
        if (shared.start >= shared.end) continue;
        if (measure.length(shared.start, shared.end) > config.overlap) continue;
        if (within(shared.start, goalEnd)) return at;
      }
    }
    return undefined;
  }

  function classify(cut: number): Boundary {
    if (isEmpty(cut, text.length)) return "unit_end";
    const level = levels.find((kind) => (cuts[cut] ?? 0) & kind);
    return level === undefined ? "grapheme" : NAMES[level];
  }

  let previous: Previous | undefined;
  for (let first = peek(0); first; first = peek(0)) {
    const second = peek(1);
    // A heading asks for room for what follows it, when the two can share a chunk at all.
    const goal =
      second && isHeading(first) && fits(first.start, second.end)
        ? { start: first.start, end: second.end }
        : first;
    const from = (previous && overlapStart(previous, goal)) ?? first.start;

    let take = 1;
    let last = first;
    for (let next = peek(take); next && fits(from, next.end); next = peek(take)) {
      last = next;
      take++;
    }
    // Do not end on a heading whose text would fit with it in the next chunk.
    for (let next = peek(take); take > 1 && next && isHeading(last) && fits(last.start, next.end); ) {
      next = last;
      take--;
      last = queue[take - 1] ?? first;
    }
    queue.splice(0, take);

    const span = trim(from, last.end);
    // Every chunk must hold new text, within both limits, on grapheme boundaries.
    if (
      span.end <= (previous?.end ?? 0) ||
      !within(span.start, span.end) ||
      !index.isBoundary(span.start) ||
      !index.isBoundary(span.end)
    ) {
      throw new IntegrityError("integrity_boundary");
    }
    const boundary = classify(last.end);
    yield {
      ...span,
      length: measure.length(span.start, span.end),
      overlapPrevious:
        previous && span.start < previous.end ? measure.length(span.start, previous.end) : 0,
      boundary,
    };
    previous = { ...span, boundary };
  }
}
