import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Live tests against the local gateway: `npm run ai:start`, then `npm run test:ai`.
// Values already in the environment are used as they are; otherwise local env files are read.
if (!process.env.LITELLM_API_KEY) {
  Object.assign(process.env, loadEnv("development", process.cwd(), "LITELLM_"));
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/integration/litellm/**/*.test.ts"],
    globalSetup: ["./tests/integration/litellm/global-setup.ts"],
    testTimeout: 30_000,
  },
});
