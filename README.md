# Kisan AI

An independent multilingual AI assistant that helps Indian farmers discover, understand and compare government agricultural schemes and assess potential eligibility.

> **Not an official government service.** Kisan AI does not guarantee eligibility, approve benefits or submit applications. Always confirm with the official source or the relevant government office.

## Status

**Documentation only (Phase 0).** There is no application code, database or running service yet. Everything described as architecture or features is planned, not built.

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

Nothing to run yet. Setup instructions will be added in Phase 1A. The target Node.js version is in [.nvmrc](.nvmrc).

## License

[MIT](LICENSE), copyright 2026 Kiran PV. It covers the original application code in this repository only.

Third-party government documents and content are **not** automatically covered. Their reuse depends on their own terms ([Data sources](docs/DATA_SOURCES.md)).
