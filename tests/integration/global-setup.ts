import { localStack, sql } from "./local-stack";

// Fails the whole run, before any test is collected, when the database is unavailable.
// Without this, a failing beforeAll reports every test as "skipped".
export default function requireLocalStack() {
  try {
    localStack();
    sql("select 1 from public.schemes limit 1;");
  } catch (cause) {
    throw new Error(
      "test:db needs the local Kisan AI database. Start Docker, then run `npm run db:start` (and `npm run db:reset` if the table is missing).",
      { cause },
    );
  }
}
