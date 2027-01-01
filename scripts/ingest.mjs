// Local developer command: ingest a manifest and keep nothing.
import { runCli } from "./run-cli.mjs";

await runCli("src/features/knowledge-base/ingestion/cli.ts");
