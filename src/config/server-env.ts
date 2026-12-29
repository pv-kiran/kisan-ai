import "server-only";

import { z } from "zod";

import { parseQuota } from "@/lib/ai/llm/quota";

const gatewayEnvSchema = z.object({
  LITELLM_BASE_URL: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = URL.parse(value);
    if (!url || url.username || url.password) return false;
    // The key travels in a header, so plain HTTP is allowed to this machine only.
    return url.protocol === "https:" || ["127.0.0.1", "localhost"].includes(url.hostname);
  }),
  LITELLM_API_KEY: z.string().regex(/^sk-\S{16,}$/),
});

// Null when AI is not configured, so pages that do not need it keep working.
export function getGatewayEnv() {
  const parsed = gatewayEnvSchema.safeParse({
    LITELLM_BASE_URL: process.env.LITELLM_BASE_URL,
    LITELLM_API_KEY: process.env.LITELLM_API_KEY,
  });
  return parsed.success
    ? { baseUrl: parsed.data.LITELLM_BASE_URL, apiKey: parsed.data.LITELLM_API_KEY }
    : null;
}

// Confirmed account quotas. Null when missing or malformed, which blocks generation.
export function getQuota(name: "LLM_CHAT_QUOTA" | "LLM_BACKUP_QUOTA") {
  return parseQuota(process.env[name]);
}
