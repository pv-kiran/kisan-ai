---
paths:
  - "**/*.{ts,tsx}"
---

# TypeScript rules

- Keep `strict` mode on. Do not loosen compiler or lint settings to make an error go away.
- Avoid `any`. Use `unknown` for untrusted values and narrow before use.
- Validate external data (requests, environment, database JSON, provider and model responses) with Zod, and derive types from the schema with `z.infer`.
- Model variant states as discriminated unions and handle every case, with a `never` check.
- Avoid type assertions and non-null `!`. If one is unavoidable, say why in a comment. `as const` is fine.
- Handle errors explicitly: no empty `catch`, no swallowed promises. Return typed results for expected failures; throw for bugs.
- Error messages shown to users must not expose internals.
