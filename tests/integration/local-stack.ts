import { execFileSync } from "node:child_process";
import { z } from "zod";

const cli = "node_modules/supabase/dist/supabase.js";
const dbContainer = "supabase_db_kissan_ai";

const runCli = (args: string[]) =>
  execFileSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    env: { ...process.env, DO_NOT_TRACK: "1" },
  });

// Reads the local keys into memory. They are never printed or written to disk.
export function localStack() {
  const output = runCli(["status", "-o", "json"]);
  const status = z
    .object({ API_URL: z.url(), PUBLISHABLE_KEY: z.string().min(1) })
    .parse(JSON.parse(output.slice(output.indexOf("{"))));

  // These tests create users and attempt writes: refuse anything but this machine.
  const host = new URL(status.API_URL).hostname;
  // 54321 is this project's port in supabase/config.jsonc, and SQL goes to its container by name.
  if ((host !== "127.0.0.1" && host !== "localhost") || new URL(status.API_URL).port !== "54321") {
    throw new Error("Integration tests run against the local Kisan AI stack only.");
  }
  return { url: status.API_URL, publishableKey: status.PUBLISHABLE_KEY };
}

// Runs SQL as the database owner. Use it to inspect state, never as evidence that RLS works.
export function sql(script: string): string {
  return execFileSync(
    "docker",
    ["exec", "-i", dbContainer, "psql", "-U", "postgres", "-d", "postgres",
      "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"],
    { input: script, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
}

export const generateTypes = () =>
  runCli(["gen", "types", "typescript", "--local", "--schema", "public"]);
