# Architecture

The application shell (Phase 1A) and a read-only scheme list on local Supabase (Phase 1B) are implemented, as is a server-only client for the LiteLLM gateway (`lib/ai/llm`: generation, streaming, routing and limits; see [Generation](#generation)). The scheme list path is: page → `features/schemes/data` repository → request-scoped client in `lib/supabase` → RLS. Each item is marked **Finalized** (agreed), **Proposed** (needs validation) or **Open** (undecided).

A modular monolith with feature-based folders.

## Stack (finalized)

| Concern | Choice |
|---|---|
| App | Next.js App Router, TypeScript strict |
| UI | Tailwind CSS, shadcn/ui |
| RAG orchestration | LangChain.js |
| Chat streaming and UI | Vercel AI SDK |
| LLM routing | LiteLLM Proxy in Docker |
| Initial LLM candidates | Gemini, Groq (free tier) |
| Optional, disabled by default | DeepSeek, Claude |
| Embedding candidates | Gemini (initial); BGE-M3, multilingual E5 (alternatives) |
| Data | Supabase PostgreSQL, pgvector, Auth, Storage |
| Validation | Zod |
| Testing | Vitest, Playwright |

Model IDs, embedding dimensions and dependency versions are verified in the phase that introduces them.

## Ownership (finalized)

| Owner | Responsibility | Does not do |
|---|---|---|
| LangChain | RAG orchestration | Provider fallback, UI streaming |
| Vercel AI SDK | Chat stream and UI integration | Retrieval, routing |
| LiteLLM | Provider routing and fallback | Business logic |
| Supabase | Persistence and vector retrieval | Eligibility decisions |
| TypeScript | Deterministic eligibility | — |
| Zod | Validating external input and structured AI output | — |

## System (proposed)

```mermaid
flowchart LR
    U[Browser] --> N[Next.js server]
    N --> F[Feature modules]
    F --> LC[LangChain.js]
    F --> E[Eligibility engine<br/>pure TypeScript]
    LC --> S[(Supabase<br/>Postgres + pgvector<br/>Auth, Storage)]
    E --> S
    LC --> LL[LiteLLM Proxy]
    LL --> G[Gemini]
    LL --> Q[Groq]
    LL -. disabled .-> O[DeepSeek / Claude]
    LC --> A[Stream adapter] --> V[Vercel AI SDK stream] --> U
```

**Approved as proposed:** LangChain calls LiteLLM, and an adapter converts LangChain output into the Vercel AI SDK stream. The exact client and adapter depend on compatibility testing (Phases 1D and 2).

**Proposed:** embeddings also go through LiteLLM. This is not yet validated, including whether provider-specific embedding options pass through the proxy. In either design there is **no automatic cross-model embedding fallback** (finalized).

## Directory layout (proposed; created only when needed)

```text
src/app          Routes, layouts, route handlers (thin)
src/features     chat, knowledge-base, schemes, eligibility, comparison, admin, playground, auth
  <feature>/data Database access for that feature, where appropriate
src/lib          Shared clients and utilities
  supabase       Supabase clients
  ai/llm         LLM access
  ai/embeddings  Embedding access
  ai/rag         Shared RAG pipeline
src/components   Shared UI
src/config       Validated environment and model configuration
src/hooks        Shared client hooks
src/types        Shared types
supabase         Config, migrations, seed
infrastructure/litellm  Proxy configuration
tests            Integration and E2E tests
scripts          Ingestion and evaluation scripts
docs, .claude, .github
```

Rules: features do not import each other's internals; route handlers validate input and delegate; secrets stay in server-only modules. Server Components are the default.

## Ingestion (proposed)

```mermaid
flowchart LR
    A[Verified official source] --> B[Parse] --> C[Clean] --> D[Extract metadata] --> E[Chunk] --> F[Embed] --> G[(pgvector)]
```

Each document records source URL, issuing authority, language, publication and revision dates, applicability (region, period), retrieval date and content hash. Superseded documents are marked, not silently overwritten.

Each vector records its embedding model, version and dimension. Queries search only vectors from the same space. Changing models means re-embedding into a new space, then switching over.

## Query (proposed)

```mermaid
sequenceDiagram
    participant U as User
    participant N as Next.js
    participant R as RAG (LangChain)
    participant DB as pgvector
    participant L as LiteLLM
    U->>N: Question
    N->>N: Validate and rate limit
    N->>R: Query
    R->>L: Embed query
    L-->>R: Vector
    R->>DB: Similarity search with filters
    DB-->>R: Chunks and metadata
    alt Evidence insufficient
        R-->>U: Abstain
    else Evidence sufficient
        R->>L: Prompt with delimited context
        L-->>R: Token stream
        R-->>U: Streamed answer and citations
        R->>R: Check citations against retrieved chunks
    end
```

Citations are resolved from retrieved chunk IDs and verified document metadata, never from URLs written by the model. A valid ID does not show that the passage supports the claim, so [correctness is evaluated separately](EVALUATION.md#generation-metrics). Because text streams before the full answer exists, how to handle a failed post-stream check is **open** (Phase 2).

Baseline semantic retrieval comes first. Hybrid search, query rewriting and reranking are added only after measurement ([Evaluation](EVALUATION.md)).

## Eligibility (finalized principle)

```mermaid
flowchart LR
    I[User answers] --> Z[Zod validation] --> R[Versioned TypeScript rules] --> O[Likely eligible / Likely not / Cannot determine]
    O --> X[Explanation with rule sources]
```

An LLM may help explain a result but never produces or changes it.

## Open decisions

| Decision | Resolve by |
|---|---|
| Which verified Kerala scheme to include | 5 |
| LangChain model client and stream adapter | 1D, 2 |
| Embeddings via LiteLLM; model and dimension | 2 |
| Abstention threshold and post-stream citation failure handling | 2 |
| Malayalam and Hindi keyword search support in Postgres | 3 |
| Where application rate-limit counters live, and how guests are identified | 2 |
| Internationalization library | 7 |
| Cloud hosting for Next.js, Supabase and LiteLLM within ₹0 (local-first until then) | 9 |

## Generation

`generateCompletion` and `streamCompletion` (server only) → quota reservation → gateway alias → provider. No page or route calls them yet.

| File in `src/lib/ai/llm/` | Responsibility |
|---|---|
| `settings.ts` | The two allowed models and default limits |
| `request.ts` | Request validation and input token estimate |
| `quota.ts` | Per-model counters, cooldown, concurrency |
| `attempt.ts`, `sse.ts` | One HTTP request: deadlines, validation, streaming |
| `errors.ts` | Typed errors and what each allows next |
| `generate.ts` | Retry, fallback and the overall deadline |

**Ownership:** the app owns retries, fallback and quotas. The gateway translates to each provider, has zero retries and no fallback, and keeps a per-minute request limit as a backstop. Reason: LiteLLM 1.108.35 has no daily limits or first-token deadline, and applies retries to each model separately.

| Failure before any visible text | Next step |
|---|---|
| 5xx | One retry of the primary, then backup |
| Gateway unreachable | One retry; no backup, which shares the gateway |
| 429 with `Retry-After` up to 3 s | Wait, one retry, then backup |
| Other 429, daily quota | Backup; pause the model (1 minute, or 1 hour for daily) |
| Timeout, empty or cut stream | Backup |
| Invalid request, authentication, unknown model, safety block, malformed reply, cancellation | Stop |

At most three attempts, one retry and one switch within 60 s. After visible text, any failure is reported as `interrupted` with `partial: true`.

**Defaults:** 20 s per non-streaming attempt; streaming 15 s to first text and 15 s of silence; 4,000 estimated input tokens; 1,024 output tokens including reasoning; 2 concurrent generations; 80% of each configured quota.

## Document ingestion (as built)

`manifest → path and size checks → one bounded read → file hash → extraction → normalization → quality flags → content hashes → metadata validation → LangChain Documents`. Files are processed one at a time, results stay in memory, and nothing is fetched or written.

| File in `src/features/knowledge-base/ingestion/` | Responsibility |
|---|---|
| `contracts.ts` | Manifest, metadata and result types |
| `limits.ts`, `errors.ts` | Limits, parser versions, error codes |
| `source-file.ts`, `local-path.ts` | Path checks and bounded reads |
| `text-loaders.ts` | UTF-8 decoding and the two JSON shapes |
| `parse-worker.mjs`, `run-parser.ts` | PDF and HTML extraction; deadline, heap limit, reply validation |
| `pdf-annotations.mjs` | Detects annotations whose text is not extracted |
| `normalize.ts` | Preprocessing and quality flags |
| `ingest.ts`, `cli.ts` | Orchestration, hashing, duplicates, report |

**Units:** one Document per PDF page, per JSON record, and per TXT or HTML file. Empty pages get no Document but stay in the report.

**Preprocessing:** NFC (not NFKC), line endings (vertical tab and next-line become line breaks), trailing spaces, repeated blank lines; control characters are removed and flagged. Joiners, digits, punctuation and hyphenation are kept.

**Combining-mark guard:** before NFC, one linear pass looks for more than 64 combining marks in a row (`\p{M}`; any other character, including a joiner, ends the run). Such a unit is not normalized or altered and gets no Document, and the entry is `review_required` with `excessive_combining_marks`. Its `unitSha256` and the `contentSha256` then cover the raw extracted text. This is a defensive heuristic against slow normalization, not a rule of valid Unicode: ordinary text uses a few marks, and Unicode's stream-safe format stops at 30.

**HTML:** scripts, styles, `noscript`, `nav`, embedded objects, text inputs and hidden elements are left out. Nothing else is guessed to be boilerplate: menus outside `nav` stay, because dropping them also dropped notices. Button text, `header`, `footer`, `aside`, image `alt` text and select options are kept. List numbers follow `start`, `value` and `reversed`. A table row is one line with cells separated by `|`; `rowspan`, `colspan` and nested tables raise `complex_table`. Link addresses are not kept, only link text.

**PDF:** any annotation that is not a link, including form fields, raises `pdf_annotations` for its page, because its text is not in the page text. A failed inspection raises `pdf_annotations_unchecked`. Forms are not reconstructed.

**Identity**

| Value | SHA-256 of | Changes when |
|---|---|---|
| `documentId` | declared, not a hash | the logical document changes |
| `fileSha256` | original bytes | the file changes |
| `versionId` | `[documentId, fileSha256]` | the source version changes |
| `metadataSha256` | `[[field, value or null], …]` in the order of `METADATA_FIELDS` | any declared field changes |
| `processingFingerprint` | `[versionId, parserVersion, preprocessingVersion]` | the version or the processing changes |
| `unitSha256` | one normalized unit | that unit's text changes |
| `contentSha256` | the ordered list of normalized units | any text or unit boundary changes |

Hash inputs are JSON arrays. Paths and times are never included.

**Duplicates:** an entry is a `duplicate` only if both `processingFingerprint` and `metadataSha256` match an earlier successful entry, meaning the same document, bytes, metadata and processing. A changed file with the same text is kept as its own version and listed in `sameContentAs`. Scans without text are never compared by content.

**For Phase 2B:** `versionId` alone does not identify a record. Two entries can share it and disagree on metadata. A stored unit is identified by `processingFingerprint`, its page or record pointer, and `metadataSha256`. Text and embeddings can be reused by `unitSha256` within one embedding model. When two metadata hashes meet one `versionId`, storage must treat them as revisions and choose one deliberately, never by overwrite order.

**Metadata corrections (not implemented):** fixing a date changes `metadataSha256` only. Persistent storage should keep numbered metadata revisions of a `versionId` and update chunk metadata without re-embedding unchanged text. A changed `documentId` creates a new identity and needs an explicit retirement of the old one.

**Publication boundary:** `documentsForChunking` returns only `ready` entries; the raw report also holds `review_required` Documents, so consume it through that function. `ready` is technical: every Document stays `unreviewed` and is not verified, published or approved to be sent to an AI or embedding provider.
