# Kisan AI

An independent multilingual AI assistant that helps Indian farmers discover, understand and compare government agricultural schemes and assess potential eligibility.

> **Not an official government service.** Kisan AI does not guarantee eligibility, approve benefits or submit applications. Always confirm with the official source or the relevant government office.

## Status

**Local document chunking (Phase 2B, complete for synthetic documents).** A Next.js app with a home page and a sample scheme list read from a local Supabase database. The records are fictional. A server-side generation client calls two free-tier models through a local LiteLLM gateway, with retries, fallback and limits; live tests on 2026-12-29 succeeded with both providers, though Gemini was often overloaded or close to the time limits. A local developer command turns synthetic TXT, PDF, HTML and JSON files into validated, unreviewed documents, and a second command splits them into traceable chunks; nothing is embedded or retrieved yet, and it is not ready for public or untrusted documents. Next is Phase 2C, embedding models. There is no chat page yet, and the planned features are not built.

## Scope

- **Coverage:** Central government and Kerala schemes
- **Languages:** English, Malayalam, Hindi
- **First knowledge base:** PM-KISAN (sources [not yet verified](docs/DATA_SOURCES.md))
- **Users:** Farmers, family members, administrators, AI developers

It is also a deep technical learning project in production-oriented, full-stack retrieval-augmented generation (RAG).

## Documentation

| Document | Contents |
|---|---|
| [PRD](docs/PRD.md) | Users, MVP features, non-goals, acceptance criteria |
| [Architecture](docs/ARCHITECTURE.md) | Stack, module boundaries, data flows, open decisions |
| [Roadmap](docs/ROADMAP.md) | Phases and exit criteria |
| [Development](docs/DEVELOPMENT.md) | Environment, workflow, Git conventions, testing |
| [Security](docs/SECURITY.md) | Threats, privacy, cost controls |
| [Data sources](docs/DATA_SOURCES.md) | Candidate sources and verification checklist |
| [Evaluation](docs/EVALUATION.md) | RAG quality metrics and method |
| [Learning](docs/LEARNING.md) | Concepts by phase |
| [Step log](docs/STEP.md) | What has actually been done |

## Getting started

Use the Node.js version in [.nvmrc](.nvmrc), then:

```sh
npm ci
npm run db:start   # needs Docker
cp .env.example .env.local   # then fill it in, see Development
npm run dev
```

Open http://localhost:3000. Other commands are listed in [Development](docs/DEVELOPMENT.md#application-setup-and-commands).

## License

[MIT](LICENSE), copyright 2026 Kiran PV. It covers the original application code in this repository only.

Third-party government documents and content are **not** automatically covered. Their reuse depends on their own terms ([Data sources](docs/DATA_SOURCES.md)).
