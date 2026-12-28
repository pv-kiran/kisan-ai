import type { NextConfig } from "next";

import { findUnsafePublicEnv } from "./src/config/public-env";

// Next.js has loaded .env files by now and has not yet copied values into browser code.
const unsafe = findUnsafePublicEnv(process.env);
if (unsafe.length > 0) {
  throw new Error(`Unsafe or invalid public environment variables: ${unsafe.join(", ")}.`);
}

const nextConfig: NextConfig = {
  // Stop `next dev` from writing instructions for coding agents into AGENTS.md.
  // Project instructions live in CLAUDE.md, under our control.
  agentRules: false,
  // Also turns off Next.js upgrade and security reminders; check with `npm audit` instead.
  experimental: { agentUpgrade: false },
};

export default nextConfig;
