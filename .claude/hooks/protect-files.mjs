// PreToolUse guard: blocks direct modification of environment files.
// Exit 0 with no output: no objection (normal permission flow applies).
// Exit 2: blocked; stderr carries the reason. Messages never echo file contents.
import { readFileSync } from "node:fs";

function block(reason) {
  process.stderr.write(`protect-files: ${reason}\n`);
  process.exit(2);
}

function baseName(filePath) {
  return (
    filePath
      .split(/[\\/]/)
      .pop()
      .split(":")[0] // NTFS stream suffix, e.g. .env::$DATA
      .replace(/[. ]+$/, "") // Windows ignores trailing dots and spaces
      .toLowerCase()
  );
}

function isProtected(name) {
  const isEnv = name === ".env" || name.startsWith(".env.") || name.endsWith(".env");
  const isTemplate = name.startsWith(".env.") && name.endsWith(".example");
  return isEnv && !isTemplate;
}

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const filePath = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
  if (typeof filePath !== "string" || filePath === "") {
    block("blocked: the hook event has no file path, so it cannot be checked.");
  }
  if (isProtected(baseName(filePath))) {
    block(
      "blocked: environment files may hold secrets and must not be modified by Claude. " +
        "Put placeholders in .env.example, or ask the user to edit the real file.",
    );
  }
} catch {
  block("blocked: the hook event could not be read as JSON.");
}
