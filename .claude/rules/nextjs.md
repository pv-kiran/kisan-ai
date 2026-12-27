---
paths:
  - "src/{app,features,components,hooks}/**/*.{ts,tsx}"
  - "src/{proxy,middleware}.ts"
  - "next.config.*"
---

# Next.js rules

- Check the installed Next.js version and its documentation before using an API.
- Use the App Router. Components are Server Components by default.
- Add `"use client"` only for state, effects, event handlers or browser APIs, as low in the tree as possible.
- Mark modules holding secrets or privileged access as server-only. Pass only needed fields to Client Components.
- Keep route handlers and server actions thin: validate input, authenticate, authorize, then call a feature module.
- Authorize inside each handler and action. A layout or proxy/middleware check alone is not enough.
- Decide caching explicitly. Never put user-specific or admin data in a shared cache.
- Give data-loading routes a loading state and an error boundary.
- Organize by feature under `src/features/`. Features do not import each other's internals. `src/app/` holds routing and composition.
