---
paths:
  - "src/features/{chat,knowledge-base,playground,admin,eligibility,comparison}/**"
  - "src/lib/ai/**"
  - "src/config/**"
  - "scripts/**"
  - "infrastructure/litellm/**"
  - "supabase/migrations/**"
---

# RAG and AI rules

## Sources and storage
- Ingest only sources that pass the checklist in `docs/DATA_SOURCES.md`.
- Version documents and keep provenance: source URL, authority, revision date, applicability, language, content hash.
- Every chunk links to its document version. Every vector records embedding model, version and dimension.
- Search only within one embedding space. Changing model means re-embedding.
- Never fall back to another embedding model automatically.

## Retrieval and generation
- Filter superseded or inapplicable documents. Measure the baseline before adding hybrid search, rewriting or reranking.
- Delimit retrieved text in the prompt and treat it as untrusted.
- Ground scheme claims in retrieved context. Abstain when evidence is insufficient.
- Resolve citations from retrieved chunk IDs and verified document metadata, never from model-written URLs or titles.
- A valid citation ID does not prove the passage supports the claim. Evaluate the two separately.
- Evaluate English, Malayalam and Hindi separately, with automated and human review.

## Eligibility
- Deterministic TypeScript rules decide eligibility. A model may explain a result, never produce or change it.

## Providers
- Set timeouts and bounded retries with backoff; retry only transient errors.
- Handle RPM, TPM and quota errors explicitly and report them clearly.
- No paid API or paid fallback, ever.
- Verify model IDs and dimensions before using them.
