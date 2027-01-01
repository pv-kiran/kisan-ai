// Local developer command: ingest and chunk a manifest, and keep nothing.
import { runCli } from "./run-cli.mjs";

await runCli("src/features/knowledge-base/chunking/cli.ts");
