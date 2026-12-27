---
paths:
  - "src/**"
  - "tests/**"
  - "scripts/**"
  - "supabase/**"
  - "**/*.{test,spec}.{ts,tsx}"
---

# Testing rules

- Add or update relevant tests in the same change as the feature. Fix a bug with a test that fails without the fix.
- Unit: business logic, eligibility rules, validation. Component: interactive UI. Integration: database and RLS. Contract: provider adapters. E2E: critical user workflows.
- Security: access denial, rate limits, prompt injection, sensitive-data handling.
- Regular tests mock AI providers and need no network or API keys.
- Live AI evaluations run only on explicit request, are bounded in size, and respect free-tier quotas. They never run in the default test command or automatically in CI.
- AI evaluation follows `docs/EVALUATION.md`.
- Do not weaken, skip or delete a failing test to get a pass.
- Report the commands run and their actual results, including what was not run.
