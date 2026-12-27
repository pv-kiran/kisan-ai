import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stop `next dev` from writing instructions for coding agents into AGENTS.md.
  // Project instructions live in CLAUDE.md, under our control.
  agentRules: false,
  // Also turns off Next.js upgrade and security reminders; check with `npm audit` instead.
  experimental: { agentUpgrade: false },
};

export default nextConfig;
