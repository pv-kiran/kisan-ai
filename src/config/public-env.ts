import { z } from "zod";

// Rules for the values that Next.js copies into browser code. Imported by next.config.ts
// (build time) and env.ts (run time), so it must not use path aliases or server-only code.

const supabaseUrl = z
  .url({ protocol: /^https?$/ })
  .refine((value) => {
    const url = URL.parse(value);
    return url !== null && url.username === "" && url.password === "";
  });

// Publishable keys only. This also rejects sb_secret_ keys and JWT-style keys.
const publishableKey = z.string().regex(/^sb_publishable_[A-Za-z0-9_-]+$/);

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
});

function isPrivilegedKey(value: string): boolean {
  // Supabase secret keys, and "sk-" keys such as the LiteLLM master key.
  if (value.startsWith("sb_secret_") || value.startsWith("sk-")) return true;
  const payload = value.split(".")[1];
  if (!value.startsWith("eyJ") || !payload) return false;
  try {
    return atob(payload.replace(/-/g, "+").replace(/_/g, "/")).includes('"service_role"');
  } catch {
    return false;
  }
}

// Checks only the values that were supplied, so a build without Supabase still works.
// Returns the names of bad variables, never their values.
export function findUnsafePublicEnv(env: Record<string, string | undefined>): string[] {
  const bad = new Set<string>();
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith("NEXT_PUBLIC_") || !value) continue;
    if (isPrivilegedKey(value.trim())) bad.add(name);
  }
  for (const [name, schema] of Object.entries(publicEnvSchema.shape)) {
    const value = env[name];
    if (value && !schema.safeParse(value).success) bad.add(name);
  }
  return [...bad].sort();
}
