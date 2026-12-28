import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { listPublishedSchemes } from "@/features/schemes/data/scheme-repository";
import type { Database } from "@/lib/supabase/database.types";

import { generateTypes, localStack, sql } from "./local-stack";

vi.mock("server-only", () => ({}));

const published = ["DEMO-SEED-SUPPORT", "DEMO-SOIL-CHECK", "DEMO-WATER-SAVER"];
const email = `rls-test-${randomUUID()}@example.test`;

const snapshot = () => sql("select json_agg(s order by s.code) from public.schemes s;");
const lines = (output: string) => output.split(/\r?\n/).filter(Boolean);
// Every table, column and function privilege the API roles actually hold.
const privileges = () =>
  lines(sql(`with roles(r) as (values ('anon'), ('authenticated'), ('service_role'))
    select 'table ' || r || ' ' || p from roles,
      unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
      where has_table_privilege(r, 'public.schemes', p)
    union all
    select 'column ' || r || ' ' || p from roles,
      unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) p
      where has_any_column_privilege(r, 'public.schemes', p)
    union all
    select 'function ' || r from roles
      where has_function_privilege(r, 'public.set_updated_at()', 'EXECUTE')
    union all
    select 'schema-create ' || r from roles where has_schema_privilege(r, 'public', 'CREATE')
    union all
    select 'public-grant table' from pg_class c, aclexplode(c.relacl) a
      where c.oid = 'public.schemes'::regclass and a.grantee = 0
    union all
    select 'public-grant function' from pg_proc f,
      aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
      where f.oid = 'public.set_updated_at()'::regprocedure and a.grantee = 0
    order by 1;`));
const expectedPrivileges = [
  "column anon SELECT",
  "column authenticated SELECT",
  "table anon SELECT",
  "table authenticated SELECT",
];
const expectedPolicy =
  "Published schemes are readable|SELECT|{anon,authenticated}|(status = 'published'::text)";
const policies = () =>
  sql(`select policyname, cmd, roles, qual from pg_policies
       where schemaname = 'public' and tablename = 'schemes';`);

let anon: SupabaseClient<Database>;
let authenticated: SupabaseClient<Database>;
let before: string;

beforeAll(async () => {
  const { url, publishableKey } = localStack();
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  anon = createClient<Database>(url, publishableKey, options);
  authenticated = createClient<Database>(url, publishableKey, options);

  const { data, error } = await authenticated.auth.signUp({ email, password: randomUUID() });
  if (error || !data.session) throw new Error("Could not sign in the synthetic test user.");
  const claims = JSON.parse(
    Buffer.from(data.session.access_token.split(".")[1] ?? "", "base64url").toString(),
  );
  expect(claims.role).toBe("authenticated");

  before = snapshot();
});

afterAll(() => {
  sql(`delete from auth.users where email = '${email}';`);
});

describe("migration and seed", () => {
  it("applies the migration and creates the five fictional rows", () => {
    expect(lines(sql("select version from supabase_migrations.schema_migrations;")))
      .toContain("20261228000000");
    expect(sql("select status, count(*) from public.schemes group by 1 order by 1;")
      .split(/\r?\n/)).toEqual(["archived|1", "draft|1", "published|3"]);
  });
});

describe("privileges and row level security", () => {
  it("grants app roles SELECT, and service_role and PUBLIC nothing", () => {
    expect(privileges()).toEqual(expectedPrivileges);
  });

  it("has RLS enabled on every table in the public schema", () => {
    expect(sql(`select count(*) from pg_class where relnamespace = 'public'::regnamespace
                and relkind in ('r', 'p') and not relrowsecurity;`)).toBe("0");
  });

  it("has RLS enabled with one read-only policy", () => {
    expect(sql("select relrowsecurity from pg_class where oid = 'public.schemes'::regclass;")).toBe("t");
    expect(policies()).toBe(expectedPolicy);
  });

  describe.each([
    ["anonymous", () => anon],
    ["authenticated", () => authenticated],
  ])("an %s user", (_name, client) => {
    it("reads published schemes only", async () => {
      const { data, error } = await client().from("schemes").select("code").order("code");

      expect(error).toBeNull();
      expect(data?.map((row) => row.code)).toEqual(published);
    });

    it("gets no draft or archived rows when asking for them", async () => {
      const { data, error } = await client()
        .from("schemes").select("code").in("status", ["draft", "archived"]);

      expect(error).toBeNull();
      expect(data).toEqual([]);
    });

    it("cannot insert, update or delete, and the data stays unchanged", async () => {
      const table = client().from("schemes");
      const row = { code: "DEMO-INTRUDER", name: "x", description: "x",
        jurisdiction: "central", status: "published" };

      const results = [
        await table.insert(row),
        await client().from("schemes").update({ name: "changed" }).eq("code", "DEMO-SOIL-CHECK"),
        await client().from("schemes").delete().eq("code", "DEMO-SOIL-CHECK"),
      ];

      expect(results.map((result) => result.error?.code)).toEqual(["42501", "42501", "42501"]);
      expect(snapshot()).toBe(before);
    });
  });

  // Grants write privileges inside a transaction that is always rolled back, to show
  // that RLS alone still blocks writes.
  describe.each(["anon", "authenticated"])("RLS without the privilege layer, as %s", (role) => {
    const open = `begin;
      grant insert, update, delete on public.schemes to ${role};
      set local role ${role};`;

    // Each case checks its own cleanup, so no test depends on running after another.
    afterEach(() => {
      expect(privileges()).toEqual(expectedPrivileges);
      expect(policies()).toBe(expectedPolicy);
      expect(snapshot()).toBe(before);
    });

    it("updates and deletes no rows", () => {
      const output = sql(`${open}
        with u as (update public.schemes set name = 'changed' returning 1) select count(*) from u;
        with d as (delete from public.schemes returning 1) select count(*) from d;
        rollback;`);

      expect(output.split(/\r?\n/)).toEqual(["0", "0"]);
    });

    it("rejects an insert", () => {
      expect(() =>
        sql(`${open}
          insert into public.schemes (code, name, description, jurisdiction, status)
          values ('DEMO-INTRUDER', 'x', 'x', 'central', 'published');
          rollback;`),
      ).toThrow(/row-level security/);
    });
  });
});

describe("constraints and timestamps", () => {
  const valid = { code: "'DEMO-NEW'", name: "'n'", description: "'d'",
    jurisdiction: "'central'", status: "'draft'" };

  it.each([
    ["a duplicate code", { code: "'DEMO-SOIL-CHECK'" }, "schemes_code_key"],
    ["a badly formed code", { code: "'demo new'" }, "schemes_code_format"],
    ["a blank name", { name: "'  '" }, "schemes_name_not_blank"],
    ["a blank description", { description: "''" }, "schemes_description_not_blank"],
    ["another jurisdiction", { jurisdiction: "'tamil-nadu'" }, "schemes_jurisdiction_allowed"],
    ["another status", { status: "'deleted'" }, "schemes_status_allowed"],
    ["a missing name", { name: "null" }, "not-null constraint"],
  ])("rejects %s", (_name, change, message) => {
    const row = { ...valid, ...change };

    expect(() =>
      sql(`begin;
        insert into public.schemes (${Object.keys(row).join(", ")})
        values (${Object.values(row).join(", ")});
        rollback;`),
    ).toThrow(message);
  });

  it("fires the trigger for a role without EXECUTE on its function", () => {
    const output = sql(`begin;
      grant select, update on public.schemes to service_role;
      set local role service_role;
      update public.schemes set name = 'changed' where code = 'DEMO-SOIL-CHECK';
      select updated_at = now() from public.schemes where code = 'DEMO-SOIL-CHECK';
      rollback;`);

    expect(output).toBe("t");
    expect(privileges()).toEqual(expectedPrivileges);
  });

  it("maintains updated_at and keeps created_at", () => {
    const output = sql(`begin;
      update public.schemes set name = 'changed', created_at = 'epoch', updated_at = 'epoch'
        where code = 'DEMO-SOIL-CHECK';
      select updated_at = now() and created_at <> 'epoch' from public.schemes
        where code = 'DEMO-SOIL-CHECK';
      rollback;`);

    expect(output).toBe("t");
    expect(snapshot()).toBe(before);
  });
});

describe("application access", () => {
  it("lists schemes in name order", async () => {
    // Added last but sorts first, so insertion order cannot pass this by chance.
    sql(`insert into public.schemes (code, name, description, jurisdiction, status)
         values ('DEMO-ZZ-ORDER', 'AAA (fictional)', 'x', 'central', 'published');`);
    try {
      const result = await listPublishedSchemes(anon);

      expect(result.status === "success" && result.schemes.map((s) => s.code)).toEqual([
        "DEMO-ZZ-ORDER",
        ...published,
      ]);
    } finally {
      sql("delete from public.schemes where code = 'DEMO-ZZ-ORDER';");
    }
    expect(snapshot()).toBe(before);
  });

  it("lists the published schemes through the repository", async () => {
    const result = await listPublishedSchemes(anon);

    expect(result.status === "success" && result.schemes.map((s) => s.code).sort()).toEqual(published);
  });

  it("has committed types that match the database", () => {
    const normalize = (text: string) => text.replace(/\r\n/g, "\n").trim();

    expect(normalize(readFileSync("src/lib/supabase/database.types.ts", "utf8")))
      .toBe(normalize(generateTypes()));
  });
});
