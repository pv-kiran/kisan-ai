import { describe, expect, it } from "vitest";

import { findUnsafePublicEnv } from "@/config/public-env";

const url = "NEXT_PUBLIC_SUPABASE_URL";
const key = "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY";
// A made-up token whose payload claims the service role.
const serviceJwt = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role: "service_role" }))}.signature`;

describe("findUnsafePublicEnv", () => {
  it("allows a build with nothing supplied", () => {
    expect(findUnsafePublicEnv({})).toEqual([]);
    expect(findUnsafePublicEnv({ [url]: "", [key]: "" })).toEqual([]);
  });

  it.each(["http://127.0.0.1:54321", "https://project.example.com"])("accepts %s", (value) => {
    expect(findUnsafePublicEnv({ [url]: value, [key]: "sb_publishable_abc-123_x" })).toEqual([]);
  });

  it.each(["localhost:54321", "ftp://example.com", "not a url", "http://user:pass@example.com"])(
    "rejects the URL %s",
    (value) => {
      expect(findUnsafePublicEnv({ [url]: value })).toEqual([url]);
    },
  );

  it.each(["sb_publishable_", "sb_secret_abc", serviceJwt, "anything"])(
    "rejects a bad key (%#)",
    (value) => {
      expect(findUnsafePublicEnv({ [key]: value })).toEqual([key]);
    },
  );

  it.each(["sb_secret_abc", "sk-synthetic", serviceJwt])("rejects a privileged key under any public name (%#)", (value) => {
    expect(findUnsafePublicEnv({ NEXT_PUBLIC_OTHER: value })).toEqual(["NEXT_PUBLIC_OTHER"]);
    expect(findUnsafePublicEnv({ SERVER_ONLY_VALUE: value })).toEqual([]);
  });
});
