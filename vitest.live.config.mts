import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// REAL provider requests. Run only on purpose: LLM_LIVE_CONFIRM=yes npm run test:ai:live
// Local env files are read only for a confirmed run; values already in the environment win.
if (process.env.LLM_LIVE_CONFIRM === "yes") {
  const local = loadEnv("development", process.cwd(), ["LITELLM_", "LLM_"]);
  for (const [name, value] of Object.entries(local)) process.env[name] ||= value;
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/live/**/*.test.ts"],
    globalSetup: ["./tests/live/global-setup.ts"],
    testTimeout: 90_000,
    fileParallelism: false,
    retry: 0,
    reporters: ["verbose"],
  },
});
