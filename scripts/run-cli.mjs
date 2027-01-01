// Loads a TypeScript developer command with Vite, which is already installed and which does not
// read env files here (runnerImport sets envDir: false).
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runnerImport } from "vite";

export async function runCli(entry) {
  // @langchain/core ships tracing code. These commands start no traced run, and this removes the
  // settings that would switch tracing on, as a second safeguard.
  for (const name of Object.keys(process.env)) {
    if (/^(LANGSMITH|LANGCHAIN)_/i.test(name)) delete process.env[name];
  }
  const root = fileURLToPath(new URL("..", import.meta.url));
  let command;
  try {
    ({ module: command } = await runnerImport(path.join(root, entry), {
      root,
      resolve: { tsconfigPaths: true },
      logLevel: "error",
    }));
    if (typeof command.main !== "function") throw new Error("no main");
  } catch {
    // No message: it names files. 2 means nothing ran, as in both commands.
    console.error("Command not run: load_failed.");
    process.exitCode = 2;
    return;
  }
  process.exitCode = await command.main(process.argv.slice(2), root);
}
