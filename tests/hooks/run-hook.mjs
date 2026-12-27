// Runs a hook script with a synthetic event on stdin. Nothing in the event is executed.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function runHook(script, event) {
  const path = fileURLToPath(new URL(`../../.claude/hooks/${script}`, import.meta.url));
  const input = typeof event === "string" ? event : JSON.stringify(event);
  return spawnSync(process.execPath, [path], { input, encoding: "utf8", timeout: 10_000 });
}
