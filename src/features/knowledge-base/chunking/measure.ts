// Length measurement. Only graphemes are implemented; a token measure would plug in as another
// SpanMeasure, and need not be additive across spans.
export type SpanMeasure = {
  id: string;
  unit: "graphemes";
  exact: boolean;
  length(start: number, end: number): number;
};

// Grapheme boundaries of one text, from a single segmentation pass, in two typed arrays.
export type GraphemeIndex = {
  text: string;
  isBoundary(position: number): boolean;
  // The number of graphemes before a boundary.
  ordinal(position: number): number;
  // The position of a boundary by its number.
  position(ordinal: number): number;
};

export function indexGraphemes(text: string, segmenter: Intl.Segmenter): GraphemeIndex {
  const ordinals = new Int32Array(text.length + 1).fill(-1);
  const positions = new Int32Array(text.length + 1);
  let count = 0;
  for (const { index } of segmenter.segment(text)) {
    ordinals[index] = count;
    positions[count++] = index;
  }
  ordinals[text.length] = count;
  positions[count] = text.length;

  const ordinal = (position: number) => ordinals[position] ?? -1;
  return {
    text,
    isBoundary: (position) => ordinal(position) >= 0,
    ordinal,
    position: (number) => positions[number] ?? text.length,
  };
}

export const GRAPHEME_MEASURE_ID = "graphemes/1";

// Exact for the runtime's Unicode version. Not a token count.
export function graphemeMeasure(index: GraphemeIndex): SpanMeasure {
  return {
    id: GRAPHEME_MEASURE_ID,
    unit: "graphemes",
    exact: true,
    length: (start, end) => index.ordinal(end) - index.ordinal(start),
  };
}
