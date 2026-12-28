import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/lib/supabase/database.types";

const schemeSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string(),
  jurisdiction: z.enum(["central", "kerala"]),
});

export type Scheme = z.infer<typeof schemeSchema>;

export type SchemeListResult =
  | { status: "success"; schemes: Scheme[] }
  | { status: "error" };

export const QUERY_TIMEOUT_MS = 5_000;

export async function listPublishedSchemes(
  client: SupabaseClient<Database>,
  { timeoutMs = QUERY_TIMEOUT_MS }: { timeoutMs?: number } = {},
): Promise<SchemeListResult> {
  const signal = AbortSignal.timeout(timeoutMs);
  const query = client
    .from("schemes")
    .select("id, code, name, description, jurisdiction")
    // RLS already hides other rows; this states the intent of the query as well.
    .eq("status", "published")
    .order("name")
    // No retries: one attempt within one deadline.
    .retry(false)
    .abortSignal(signal);

  let response: Awaited<typeof query>;
  try {
    // The signal cancels the request. The race also covers work the client does before
    // sending it, such as reading the session token.
    response = await Promise.race([query, rejectWhenAborted(signal)]);
  } catch {
    logFailure(signal.aborted ? "timeout" : "unexpected");
    return { status: "error" };
  }

  const { data, error, status } = response;
  if (error) {
    // Status 0 means no HTTP response arrived. Messages and details are never logged.
    const reason = signal.aborted ? "timeout" : status === 0 ? "network" : "http";
    logFailure(reason, status, error.code);
    return { status: "error" };
  }

  const rows = z.array(schemeSchema).safeParse(data);
  if (!rows.success) {
    console.error("Listing schemes returned unexpected data");
    return { status: "error" };
  }
  return { status: "success", schemes: rows.data };
}

function rejectWhenAborted(signal: AbortSignal) {
  return new Promise<never>((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

function logFailure(
  reason: "timeout" | "network" | "http" | "unexpected",
  status?: number,
  code?: string,
) {
  // Only a PostgreSQL or PostgREST error code is safe and useful to record.
  const safeCode = code && /^(PGRST\d+|[0-9A-Z]{5})$/.test(code) ? code : undefined;
  console.error("Listing schemes failed", { reason, status, code: safeCode });
}
