import assert from "node:assert/strict";
import { test } from "node:test";
import { runHook } from "./run-hook.mjs";

const run = (file_path, tool_name = "Write") =>
  runHook("protect-files.mjs", { tool_name, tool_input: { file_path, content: "SECRET-MARKER" } });

const blocked = [
  ".env",
  ".env.local",
  ".env.production",
  "prod.env",
  ".ENV",
  "infrastructure/litellm/.env",
  "./supabase/.env",
  "C:\\Users\\Some Name\\project\\.env",
  "C:/Users/Some Name/project/.env.local",
  "..\\.env",
  "/c/project/.env",
  ".env.",
  ".env ",
  ".env::$DATA",
  ".env.example.local",
];

const allowed = [
  ".env.example",
  ".env.local.example",
  "infrastructure\\litellm\\.env.example",
  "src/app/page.tsx",
  "C:\\project\\src\\lib\\env.ts",
  "docs/environment.md",
  ".envrc",
  "src/.env-loader/index.ts",
];

for (const path of blocked) {
  test(`blocks ${JSON.stringify(path)}`, () => {
    const result = run(path);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /protect-files: blocked/);
    assert.doesNotMatch(result.stderr, /SECRET-MARKER/);
    assert.equal(result.stdout, "");
  });
}

for (const path of allowed) {
  test(`allows ${JSON.stringify(path)}`, () => {
    const result = run(path);
    assert.equal(result.status, 0);
    assert.equal(result.stdout + result.stderr, "");
  });
}

test("checks Edit events", () => {
  assert.equal(run(".env", "Edit").status, 2);
});

test("checks NotebookEdit paths", () => {
  const event = { tool_name: "NotebookEdit", tool_input: { notebook_path: "x/.env" } };
  assert.equal(runHook("protect-files.mjs", event).status, 2);
});

const malformed = {
  "empty input": "",
  "invalid JSON": "{not json SECRET-MARKER",
  "JSON null": "null",
  "no tool_input": { tool_name: "Write" },
  "non-string path": { tool_name: "Write", tool_input: { file_path: 42 } },
  "empty path": { tool_name: "Write", tool_input: { file_path: "" } },
};

for (const [label, event] of Object.entries(malformed)) {
  test(`fails closed on ${label}`, () => {
    const result = runHook("protect-files.mjs", event);
    assert.equal(result.status, 2);
    assert.doesNotMatch(result.stderr, /SECRET-MARKER/);
  });
}
