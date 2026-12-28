import { afterEach, describe, expect, it, vi } from "vitest";

import { getPublicEnv } from "@/config/env";

const url = "http://127.0.0.1:54321";

afterEach(() => vi.unstubAllEnvs());

describe("getPublicEnv", () => {
  it("returns valid public values", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");

    expect(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL).toBe(url);
  });

  it("names missing variables", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");

    expect(getPublicEnv).toThrow(/NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rejects a secret key without echoing it", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_secret_do_not_print");

    expect(getPublicEnv).toThrow(/PUBLISHABLE_KEY/);
    expect(getPublicEnv).not.toThrow(/do_not_print/);
  });
});
