import { Worker } from "node:worker_threads";

import { z } from "zod";

import { IngestError, INGEST_ERRORS } from "./errors";
import { LIMITS } from "./limits";

const pageNotes = z.enum(["parser_warnings", "pdf_annotations", "pdf_annotations_unchecked"]);

const replySchema = z.discriminatedUnion("ok", [
  z.strictObject({
    ok: z.literal(true),
    units: z
      .array(
        z.strictObject({
          page: z.number().int().positive().optional(),
          text: z.string(),
          notes: z.array(pageNotes).optional(),
        }),
      )
      .max(LIMITS.pdfPages),
    flags: z.array(
      z.enum([
        "hidden_content_excluded",
        "struck_through_text",
        "list_numbering_uncertain",
        "parser_warnings",
        "complex_table",
      ]),
    ),
  }),
  z.strictObject({ ok: z.literal(false), code: z.enum(INGEST_ERRORS) }),
]);
export type Parsed = Extract<z.infer<typeof replySchema>, { ok: true }>;

export type ParseRequest = { kind: "pdf"; bytes: Uint8Array } | { kind: "html"; html: string };

export type ParserOptions = {
  timeoutMs?: number;
  heapMb?: number;
  // For tests only: a worker that hangs, fills memory or replies with nonsense.
  workerUrl?: URL;
  workerData?: Record<string, unknown>;
};

export async function runParser(request: ParseRequest, options: ParserOptions = {}): Promise<Parsed> {
  const worker = new Worker(options.workerUrl ?? new URL("./parse-worker.mjs", import.meta.url), {
    workerData: {
      ...request,
      ...options.workerData,
      limits: { pdfPages: LIMITS.pdfPages, codePoints: LIMITS.codePoints },
    },
    env: {}, // no keys or tracing settings reach the parser
    execArgv: [], // do not inherit the caller's loaders
    resourceLimits: { maxOldGenerationSizeMb: options.heapMb ?? LIMITS.workerHeapMb },
    stdout: true, // captured and discarded: library output can quote the document
    stderr: true,
  });
  worker.stdout.resume();
  worker.stderr.resume();

  let timer: NodeJS.Timeout | undefined;
  try {
    const reply = await new Promise<unknown>((resolve, reject) => {
      // terminate() below is what stops the parser; the timer only decides when.
      timer = setTimeout(
        () => reject(new IngestError("parse_timeout")),
        options.timeoutMs ?? LIMITS.parserTimeoutMs,
      );
      worker.once("message", resolve);
      worker.once("error", (error: Error & { code?: string }) => {
        const oom = error.code === "ERR_WORKER_OUT_OF_MEMORY";
        reject(new IngestError(oom ? "parser_out_of_memory" : "parse_failed"));
      });
      worker.once("exit", () => reject(new IngestError("parse_failed")));
    });
    const parsed = replySchema.safeParse(reply);
    if (!parsed.success) throw new IngestError("parse_failed");
    if (!parsed.data.ok) throw new IngestError(parsed.data.code);
    return parsed.data;
  } finally {
    clearTimeout(timer);
    await worker.terminate(); // success, failure and timeout alike
  }
}
