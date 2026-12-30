import { describe, expect, it, vi } from "vitest";

import { annotationNotes } from "./pdf-annotations.mjs";

describe("annotationNotes", () => {
  it.each([
    [[], []],
    [[{ subtype: "Link" }], []],
    [[{ subtype: "Link" }, { subtype: "Widget" }], ["pdf_annotations"]],
    [[{ subtype: "Stamp" }], ["pdf_annotations"]],
  ])("reads %j", async (annotations, notes) => {
    await expect(annotationNotes({ getAnnotations: async () => annotations })).resolves.toEqual(
      notes,
    );
  });

  it("does not treat a failed inspection as having no annotations", async () => {
    const getAnnotations = vi.fn(async () => {
      throw new Error("synthetic");
    });
    await expect(annotationNotes({ getAnnotations })).resolves.toEqual([
      "pdf_annotations_unchecked",
    ]);
    expect(getAnnotations).toHaveBeenCalledWith({ intent: "any" });
  });
});
