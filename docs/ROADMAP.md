# Roadmap

Phases are finalized; exit criteria are proposed. Each phase follows the [workflow](DEVELOPMENT.md#workflow) and delivers a vertical slice where possible. Testing, security and evaluation start in the first phase that needs them.

| Phase | Scope | Exit criteria | Status |
|---|---|---|---|
| 0 | Project preparation and documentation (0.24: documentation; 0.25: project rules; 0.26A: Claude Code skills; 0.26B: hooks; 0.26C: read-only subagents; 0.26D: permissions, settings and MCP review; 0.26E: integrated workflow and behavior verification; 0.27: final preparation review) | Documents reviewed and accepted | Complete |
| 1 | **Application foundation** (1A–1E) | All sub-phases meet their criteria | Closed; Gemini latency unresolved |
| 1A | Next.js foundation (learning milestones 1A.1–1A.7) | App runs; lint, type check and a test pass | Complete; visual responsive check [pending](STEP.md#phase-1a-closure) |
| 1B | Local Supabase | CLI resolved; local stack runs within memory limits; migration applies | Complete; [open and deferred items](STEP.md#phase-1b-closure) |
| 1C | LiteLLM Proxy | Pinned image runs; keys come from environment | Complete; [remaining limitations](STEP.md#phase-1c-closure) |
| 1D | Gemini and Groq | Verified model IDs; streamed test response; provider terms reviewed | Closed; both verified live, with [Gemini latency and reliability limitations](STEP.md#phases-1d-and-1e-second-live-run) |
| 1E | Routing, fallbacks; provider rate limits (RPM/TPM), bounded retries, timeouts | Failure and limit tests pass; no paid route reachable | Complete; [verified offline](STEP.md#phases-1d-and-1e-closure) |
| 2A | Local document ingestion: TXT, PDF, HTML and JSON to validated LangChain Documents | Offline tests pass on synthetic files; limits and worker termination tested | Complete; synthetic data only, [limitations](STEP.md#phase-2a-document-ingestion-2026-12-29) ([record](STEP.md#phase-2a-document-ingestion-2026-12-29)) |
| 2B | Local chunking of ready ingestion units into validated, traceable chunks | Offline tests pass on synthetic files; limits and integrity checks tested | Complete; synthetic data only, [limitations](STEP.md#phase-2b-chunking-2026-12-31) ([record](STEP.md#phase-2b-chunking-2026-12-31)) |
| 2C | Embedding models: selection, token validation and initial multilingual evaluation | Model ID, dimensions, terms and token limits verified; no paid route | Next; not started |
| 2 | RAG fundamentals: parsing, chunking, embeddings, storage, retrieval, first cited chat, initial multilingual embedding evaluation; application rate limits with the first chat endpoint | Cited answer from verified PM-KISAN content; chat limits tested; RLS tests pass; baseline metrics recorded | Not started |
| 3 | Hybrid retrieval, query rewriting, reranking, context engineering | Each change compared with the baseline | Not started |
| 4 | Authentication, authorization, RLS, farmer profiles | Tests prove user isolation and admin-only access | Not started |
| 5 | Scheme explorer, admin, document management | Documents can be added, revised and retired by administrators only | Not started |
| 6 | Eligibility engine and comparison | Rules traced to sources; unit tests cover boundaries | Not started |
| 7 | Internationalization and multilingual RAG | UI and retrieval evaluated in all three languages | Not started |
| 8 | RAG playground, evaluation, observability | Repeatable experiment comparison and tracing | Not started |
| 9 | Production engineering and deployment: security, caching, resilience, CI/CD | Production build runs locally; security review done; cloud options evaluated at ₹0 | Not started |

## Four-week schedule

A target for the portfolio version, not a commitment. Phase order does not change.

| Week | Work | Keep it small by |
|---|---|---|
| 1 | 1A–1E; start source verification and find a Malayalam and Hindi reviewer | Treating 1C–1E as one slice |
| 2 | Phase 2: cited chat and baseline metrics | One scheme first |
| 3 | Phases 4–6: authentication, minimal admin, eligibility, comparison | No polished dashboard |
| 4 | Phase 7, evaluation results, hardening, demo | Playground as a script and report |

**Cut first:** all but one measured Phase 3 improvement, the playground interface and cloud deployment. Security, verified citations, deterministic eligibility and tests are not cut.

**Target:** a production-ready V1 release candidate by **January 15, 2027**. Theory lessons and assessments are dropped for the remaining foundation phases.

## Dependencies to watch

- One verified Kerala scheme is required. Which one is not yet chosen; decide before Phase 5.
- Real content cannot be ingested until a source passes the [checklist](DATA_SOURCES.md#pre-ingestion-checklist).
- Real farmer data cannot be processed until [provider terms](SECURITY.md#privacy) are verified.
- Comparison (Phase 6) waits until PM-Kisan Maandhan Yojana sources are verified.
- Admin work (Phase 5) depends on authentication (Phase 4). No unprotected admin route or operation.
- RLS applies from the first table, not from Phase 4. Ingestion before Phase 5 runs as a local script, not an admin route.
- Public chat stays closed to real users until provider terms and abuse controls are verified.
