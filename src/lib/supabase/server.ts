import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getPublicEnv } from "@/config/env";
import type { Database } from "@/lib/supabase/database.types";

// Create one per request. It uses the publishable key, so RLS applies to every query.
export async function createClient() {
  const env = getPublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    // Read only. Writing cookies and refreshing sessions arrive with authentication and Proxy.
    { cookies: { getAll: () => cookieStore.getAll() } },
  );
}
