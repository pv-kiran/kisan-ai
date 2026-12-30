import { z } from "zod";

import { IngestError } from "./errors";

import type { ReviewReason } from "./contracts";

export type RawUnit = {
  text: string;
  page?: number;
  recordPointer?: string;
  recordId?: string;
  notes?: ReviewReason[];
};

// Strict UTF-8: a wrong encoding fails instead of producing replacement characters.
export function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new IngestError("invalid_encoding");
  }
}

const filled = z.string().refine((value) => value.trim() !== "");
const uniqueIds = (items: { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;

// Only these two shapes. Values are strings so that numbers keep their written form.
const jsonDocumentSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    schemaVersion: z.literal(1),
    kind: z.literal("faq"),
    items: z
      .array(z.strictObject({ id: filled, question: filled, answer: filled }))
      .min(1)
      .refine(uniqueIds),
  }),
  z.strictObject({
    schemaVersion: z.literal(1),
    kind: z.literal("fields"),
    records: z
      .array(
        z.strictObject({
          id: filled,
          fields: z.array(z.strictObject({ label: filled, value: filled })).min(1),
        }),
      )
      .min(1)
      .refine(uniqueIds),
  }),
]);

export function loadJson(text: string): RawUnit[] {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new IngestError("parse_failed");
  }
  const parsed = jsonDocumentSchema.safeParse(value);
  if (!parsed.success) throw new IngestError("schema_invalid");

  if (parsed.data.kind === "faq") {
    return parsed.data.items.map((item, i) => ({
      recordPointer: `/items/${i}`,
      recordId: item.id,
      text: `Question: ${item.question}\nAnswer: ${item.answer}`,
    }));
  }
  return parsed.data.records.map((record, i) => ({
    recordPointer: `/records/${i}`,
    recordId: record.id,
    text: record.fields.map((field) => `${field.label}: ${field.value}`).join("\n"),
  }));
}
