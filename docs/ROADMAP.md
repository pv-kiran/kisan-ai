# Roadmap

Phases are finalized; exit criteria are proposed. Each phase follows the [workflow](DEVELOPMENT.md#workflow) and delivers a vertical slice where possible. Testing, security and evaluation start in the first phase that needs them.

| Phase | Scope | Exit criteria | Status |
|---|---|---|---|
| 0 | Project preparation and documentation (0.24: documentation; 0.25: project rules; 0.26A: Claude Code skills; 0.26B: hooks; 0.26C: read-only subagents; 0.26D: permissions, settings and MCP review; 0.26E: integrated workflow and behavior verification; 0.27: final preparation review) | Documents reviewed and accepted | 0.24, 0.25, 0.26A, 0.26B, 0.26C and 0.26D accepted; 0.26E and 0.27 not started |
| 1 | **Application foundation** (1A–1E) | All sub-phases meet their criteria | Not started |
| 1A | Next.js foundation | App runs; lint, type check and a test pass | Not started |
| 1B | Local Supabase | CLI resolved; local stack runs within memory limits; migration applies | Not started |
| 1C | LiteLLM Proxy | Pinned image runs; keys come from environment | Not started |
| 1D | Gemini and Groq | Verified model IDs; streamed test response; provider terms reviewed | Not started |
| 1E | Routing, fallbacks; provider rate limits (RPM/TPM), bounded retries, timeouts | Failure and limit tests pass; no paid route reachable | Not started |
| 2 | RAG fundamentals: parsing, chunking, embeddings, storage, retrieval, first cited chat, initial multilingual embedding evaluation; application rate limits with the first chat endpoint | Cited answer from verified PM-KISAN content; chat limits tested; RLS tests pass; baseline metrics recorded | Not started |
| 3 | Hybrid retrieval, query rewriting, reranking, context engineering | Each change compared with the baseline | Not started |
| 4 | Authentication, authorization, RLS, farmer profiles | Tests prove user isolation and admin-only access | Not started |
| 5 | Scheme explorer, admin, document management | Documents can be added, revised and retired by administrators only | Not started |
| 6 | Eligibility engine and comparison | Rules traced to sources; unit tests cover boundaries | Not started |
| 7 | Internationalization and multilingual RAG | UI and retrieval evaluated in all three languages | Not started |
| 8 | RAG playground, evaluation, observability | Repeatable experiment comparison and tracing | Not started |
| 9 | Production engineering and deployment: security, caching, resilience, CI/CD | Production build runs locally; security review done; cloud options evaluated at ₹0 | Not started |

## Dependencies to watch

- Real content cannot be ingested until a source passes the [checklist](DATA_SOURCES.md#pre-ingestion-checklist).
- Real farmer data cannot be processed until [provider terms](SECURITY.md#privacy) are verified.
- Comparison (Phase 6) waits until PM-Kisan Maandhan Yojana sources are verified.
- Admin work (Phase 5) depends on authentication (Phase 4). No unprotected admin route or operation.
- RLS applies from the first table, not from Phase 4. Ingestion before Phase 5 runs as a local script, not an admin route.
- Public chat stays closed to real users until provider terms and abuse controls are verified.
