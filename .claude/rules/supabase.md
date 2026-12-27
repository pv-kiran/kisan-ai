---
paths:
  - "supabase/**"
  - "src/lib/supabase/**"
  - "src/features/*/data/**"
---

# Supabase rules

- Change schema only through version-controlled migrations. Do not edit an applied migration; add a new one.
- In the migration that creates a table, enable RLS and add explicit policies per operation and role. For a server-only table, grant no client policy and say so in a comment.
- Check `SECURITY DEFINER` functions and views carefully: they can bypass RLS. Set `search_path` on definer functions.
- Enforce integrity in the database: keys, foreign keys, `NOT NULL`, unique and check constraints.
- Keep separate browser and server clients. The service-role key bypasses RLS: server-only, and only where no user-scoped client can do the job, after an explicit authorization check.
- Verify the user on the server; do not trust unverified session data.
- Make multi-step writes atomic with a database function; separate client calls are not one transaction.
- Test each policy for allowed and denied access (anonymous, owner, other user, admin). A test using the service role proves nothing about RLS.
- Seed synthetic data only. Never run a reset or destructive command without approval.
