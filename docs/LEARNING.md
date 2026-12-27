# Learning Plan

Concepts to study in each phase. Listing a topic does not mean it has been covered; what was learned is recorded in [STEP.md](STEP.md).

| Phase | Concepts | Question to answer |
|---|---|---|
| 0 | RAG overview, modular monolith, scoping, Claude Code rules and skills | Why retrieve instead of relying on model memory? |
| 1A | App Router, Server and Client Components, strict TypeScript | What must run on the client, and why? |
| 1B | Local Supabase, migrations, pgvector | How is schema change made repeatable? |
| 1C–1E | LLM gateways, streaming, fallbacks, rate limits | Which errors are safe to retry? |
| 2 | Parsing, chunking, embeddings, similarity search, citations | How does chunk size affect retrieval? |
| 3 | Hybrid search, query rewriting, reranking, context windows | Did it measurably help? |
| 4 | Authentication versus authorization, RLS policies | What protects data if application code has a bug? |
| 5 | Document lifecycle, provenance, ingestion jobs | How is a superseded circular handled? |
| 6 | Rule engines, three-valued outcomes | Why must eligibility be deterministic? |
| 7 | Internationalization, cross-lingual retrieval | Can a Malayalam question find an English passage? |
| 8 | Evaluation design, tracing | How do you know a change is an improvement? |
| 9 | Threat modeling, caching, resilience, CI/CD | What fails first in production? |

## Claude Code skills (Phase 0.26A)

| Concept | In short |
|---|---|
| Anatomy | Front matter for metadata, Markdown body for the workflow |
| Discovery and activation | Claude Code finds `SKILL.md` files; a skill activates when invoked |
| Manual and automatic invocation | You type `/name`, or Claude matches the description |
| Progressive disclosure | Short metadata first, full instructions only when needed |
| Supporting resources | Extra files in the skill folder, read or run on demand |
| Invocation versus approval | Starting a workflow does not authorize its changes |
| Instructions versus enforcement | Text guides behavior; permissions, RLS, types and tests constrain it |

Details: [Development](DEVELOPMENT.md#claude-code-skills).
