// Local developer command. Loads the TypeScript pipeline with Vite, which is already installed
// and which does not read env files here (runnerImport sets envDir: false).
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runnerImport } from "vite";

// @langchain/core ships tracing code. Ingestion starts no traced run, and this removes the
// settings that would switch tracing on, as a second safeguard.
for (const name of Object.keys(process.env)) {
  if (/^(LANGSMITH|LANGCHAIN)_/i.test(name)) delete process.env[name];
}

const root = fileURLToPath(new URL("..", import.meta.url));
const { module } = await runnerImport(
  path.join(root, "src/features/knowledge-base/ingestion/cli.ts"),
  { root, resolve: { tsconfigPaths: true }, logLevel: "error" },
);
process.exitCode = await module.main(process.argv.slice(2), root);
