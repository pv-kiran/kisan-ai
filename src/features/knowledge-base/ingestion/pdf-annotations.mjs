// Text that pdf.js does not return with the page: notes, stamps, form values and other
// annotations. Plain JavaScript so that the parser worker can import it.

/** @param {{ getAnnotations(options: { intent: string }): Promise<{ subtype?: string }[]> }} page */
export async function annotationNotes(page) {
  try {
    // "any" includes annotations that are hidden on screen or only shown in print.
    const annotations = await page.getAnnotations({ intent: "any" });
    return annotations.some((a) => a.subtype !== "Link") ? ["pdf_annotations"] : [];
  } catch {
    // Unknown is not the same as none.
    return ["pdf_annotations_unchecked"];
  }
}
