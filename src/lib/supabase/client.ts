import { createBrowserClient } from "@supabase/ssr";

import { getPublicEnv } from "@/config/env";
import type { Database } from "@/lib/supabase/database.types";

// For Client Components. Nothing uses it yet.
export function createClient() {
  const env = getPublicEnv();
  return createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
