# Development

## Environment

Checked from the Windows side on 2026-12-27:

| Item | Value |
|---|---|
| Node.js | 24.13.0 |
| npm | 11.8.0 |
| Git | 2.45.1.windows.1 |
| Docker | 28.5.1 |
| Docker Compose | 2.40.3 (desktop) |
| Claude Code | 2.1.358 |
| Docker memory | 3.662 GiB |
| Logical processors | 16 |

Reported by the user, not re-checked: Windows with WSL2, about 8 GB physical RAM.

### Local Supabase

The CLI is a pinned dev dependency (`supabase` 3.8.0); run it with `npx supabase`. Docker Desktop must be running.

| Command | Does |
|---|---|
| `npm run db:start` | Starts Postgres, API gateway, PostgREST and Auth on a network named `kisan-local` |
| `npm run db:stop` | Stops them and keeps the data |
| `npm run db:reset` | **Deletes local data**, then applies migrations and seed |
| `npm run test:db` | Live database tests; fails at once if the database is unavailable |

**Local configuration:** after starting, run `npx supabase status` and copy the API URL and the **publishable** key into `.env.local` (see `.env.example`). The same output includes secret keys: do not copy or share them.

**Schema changes:** add a migration, reset, regenerate `src/lib/supabase/database.types.ts` with `npx supabase gen types typescript --local --schema public`, and run `npm run test:db`, which fails if the types are stale.

The CLI suggests an experimental "new local stack". It has not been evaluated.

### Resource limits

Measured on 2026-12-28 with the four services:

| Measure | Value |
|---|---|
| Containers together | about 256 MiB |
| Host free memory | 0.31–0.80 GB during startup, tests and resets |
| Docker memory allocation | 3.66 GiB |
| Images | about 2.4 GB |

Containers had no restarts, but host headroom is very small: one check run stalled for over an hour, and one test run skipped all tests (rerun passed; cause not captured). Measure again when LiteLLM is added in Phase 1C.

## Application setup and commands

`npm ci` installs the exact versions in the lockfile.

| Command | Does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` then `npm start` | Production build and server |
| `npm run lint` | ESLint; warnings fail |
| `npm run typecheck` | Generates route types, then runs `tsc` |
| `npm test` | Unit and component tests in `src/`, once; no database needed |
| `npm run test:db` | Live local database tests in `tests/integration/` |
| `npm run test:hooks` | Claude Code hook tests (Node test runner) |
| `npm run ingest -- <manifest>` | [Document ingestion](#document-ingestion); no services needed |
| `npm run chunk -- <manifest>` | [Chunking](#chunking); no services needed |

- **Version limits:** TypeScript stays below 6.1 and ESLint on 9 because of `eslint-config-next` 16.5.3 and its plugins; jsdom stays on 29 because later versions need Node 24.15. npm reports ESLint 9 as no longer supported, so revisit when the plugins accept 10.
- **Agent files:** `next.config.ts` turns off `agentRules` and `experimental.agentUpgrade`, which would write to `AGENTS.md`. This also turns off Next.js upgrade and security reminders, so run `npm audit` at each phase.
  - **Status:** accepted temporarily.
  - **Limitations:** the option is experimental and may change or disappear. `npm audit` covers dependency advisories but does not announce new Next.js releases.
  - **Review at every Next.js upgrade:** check that both options still exist and behave the same, whether `agentUpgrade` can be turned back on, and that `next dev` leaves no `AGENTS.md`.

## AI gateway

A local LiteLLM proxy without a database. No models are configured yet.

| Command | Does |
|---|---|
| `npm run ai:start` / `ai:stop` | Starts or removes the gateway on 127.0.0.1:4000 |
| `npm run ai:status` / `ai:logs` | Container state and recent logs |
| `npm run test:ai` | Live gateway tests; fails at once if the gateway is down |

**Setup:** create `infrastructure/litellm/.env` from its example with a random `sk-` key, and put the same value in `.env.local` as `LITELLM_API_KEY`. Without these the app still builds and runs.

**Measured on 2026-12-29:** ready in 33–35 s; about 585 MiB of a 1.5 GiB limit; image 1.31 GB; no restarts. Host free memory was 0.22–0.65 GB. Running it together with Supabase has **not** been measured.

**Upgrading:** version 1.108.35 is a long-term support release, supported until about February 10, 2027. Read the security advisories, verify the new digest with cosign against the identity on the release page, then change `compose.yaml`.

## Workflow

1. Explain the relevant concepts.
2. Inspect the existing codebase.
3. Propose an implementation plan.
4. **Wait for approval.**
5. Implement only the approved scope.
6. Run lint, type checking and relevant tests.
7. Review security and architecture implications.
8. Explain what was implemented, why and how.
9. Record changed files and actual results in [STEP.md](STEP.md).
10. **Wait for approval** before the next phase.

No commits, pushes, dependency installs or destructive operations without approval.

## Claude Code rules

| File in `.claude/rules/` | Loads |
|---|---|
| `security.md` | Every session |
| `typescript.md` | TypeScript files |
| `nextjs.md` | App, feature, component, hook and Next.js config files |
| `supabase.md` | `supabase/`, Supabase clients, feature `data/` folders |
| `rag.md` | AI libraries, AI-related features, scripts, LiteLLM config, migrations |
| `testing.md` | Source, script, database and test files |

Exact patterns are in each file's `paths` front matter; update them when folders change. Path rules load when Claude reads, writes or edits a matching file, not when a shell command changes it ([docs](https://code.claude.com/docs/en/memory)).

Rules are context, not enforcement. Deterministic checks come from [hooks](#claude-code-hooks), RLS, types, validation, tests and, later, CI, each only for what it covers.

To check loading, run `/context all` in a new session and look under memory files. On 2026-12-27 the user observed `CLAUDE.md` (about 1,000 tokens) and `security.md` (475 tokens), with no path rules listed at startup. Path rule loading is still unverified.

## Claude Code skills

| Command | Invoked by | Purpose |
|---|---|---|
| `/implement-feature [feature or phase]` | User | Plan, wait for approval, build, test, report |
| `/review-feature [feature, phase or path]` | User or Claude | Report findings; change nothing |
| `/evaluate-rag [target]` | User | Offline evaluation; report blockers |
| `/document-phase [phase]` | User | Record a phase from evidence |

### Anatomy

Each skill is `.claude/skills/<name>/SKILL.md`: YAML front matter, then instructions. `description` says when it applies, `argument-hint` shows in autocomplete, `$ARGUMENTS` receives what you type after the command, and `disable-model-invocation: true` leaves invocation to the user. A skill folder can also hold supporting files (references, examples, scripts) used on demand; these four need none.

### Discovery metadata and instructions

| | Metadata (name, description) | Full instructions |
|---|---|---|
| Model-invocable skill | In context from startup | Loaded when invoked |
| Manual-only skill | Not in Claude's context | Loaded when you invoke it |

This staged loading is progressive disclosure. Once loaded, a skill's text stays in the conversation. Context savings have not been measured here.

### Limits

- Invoking a skill is not approval to implement; the approval gate in `CLAUDE.md` still applies.
- Skills are instructions, not enforcement. `review-feature` is read-only by instruction only: nothing technically stops a write. Permission prompts and deny rules are separate controls.
- No skill sets `allowed-tools`, `disallowed-tools`, `context`, `agent` or `model`.

### Checking discovery

Run `/skills`; all four should be listed under project skills. If not, run `/reload-skills` or start a new session. `claude --debug` shows front matter errors. On 2026-12-27 the user observed all four in the skills menu, and only `review-feature` in model context (about 80 tokens). Listing a skill does not show that it behaves correctly ([docs](https://code.claude.com/docs/en/skills)).

## Claude Code hooks

Limited development guardrails, **not a complete security boundary**. Registered in `.claude/settings.json` as `PreToolUse` command hooks, which run before a tool call.

| Script in `.claude/hooks/` | Matcher | Blocks |
|---|---|---|
| `protect-files.mjs` | `Write\|Edit\|NotebookEdit` | Modifying environment files |
| `guard-commands.mjs` | `Bash\|PowerShell` | Listed destructive commands |

The [policies and bypass paths](SECURITY.md#development-guardrails) are in Security.

### How a call flows

1. A tool call reaches the `PreToolUse` event. The matcher is compared with the tool name.
2. Claude Code starts `node` directly with the script path in `args` (no shell, so spaces in the path are safe).
3. The event arrives as JSON on **stdin**, including `tool_name` and `tool_input`.
4. The script answers with an exit code. **0** with no output: no objection, and normal permissions still apply. **2**: blocked, with the reason on **stderr**. These hooks print nothing on **stdout**, so they never approve anything.

### Failure behavior and recovery

Invalid or incomplete events are blocked. `onFailure: "block"` also blocks when a hook crashes, is missing or exceeds its 10-second timeout. Without it, those cases let the call through.

A broken hook therefore stops all edits and shell commands. To recover, in your own editor:

1. Open `.claude/settings.json` and set `"disableAllHooks": true`.
2. Fix the script and run the tests below.
3. Remove `disableAllHooks` and check `/hooks`.

This is for repair only, not a way around a block.

### Testing

```sh
node --test "tests/hooks/*.test.mjs"
```

The tests send synthetic events to the scripts; no command in them is run. `/hooks` lists what is registered. `claude --debug` logs hook runs ([docs](https://code.claude.com/docs/en/hooks)).

## Claude Code subagents

A subagent works in its own context with its own instructions and returns a report. These three only review.

| Agent in `.claude/agents/` | Reviews |
|---|---|
| `code-reviewer` | Architecture, TypeScript, Next.js, React, validation, maintainability, performance, tests |
| `security-reviewer` | Auth, RLS, secrets, prompt injection, untrusted documents, privacy, provider limits, hooks |
| `rag-evaluator` | Ingestion to citations, abstention, multilingual quality, existing evidence |

Each sets `tools: Read, Grep, Glob`, `disallowedTools: mcp__*` and `model: inherit`.

**Use:** ask for one by name, for example "use the security-reviewer agent on the auth changes", or ask `/review-feature` to delegate. Delegation is by request and not all three at once. Each run uses additional plan usage.

**Limits**

- Reviewers cannot run commands, so the main session supplies requirements, changed files, diff information and test evidence.
- Observed on 2.1.358: each reviewer had only `Read`, `Grep` and `Glob`, with no write, shell or MCP tools, in foreground and background. Interactive sessions also give a `SubagentHandback` tool for returning the report.
- MCP exclusion was tested with a synthetic local server. The allowlist alone resolved without MCP tools, so the separate effect of `disallowedTools` was not isolated.
- Not reading environment files is an instruction only. `Read` and search tools can open them, and the hooks block only writes.
- They load `CLAUDE.md` and project rules, run in the session's permission mode, and project hooks apply ([docs](https://code.claude.com/docs/en/sub-agents)).

## Claude Code settings, permissions and MCP

### Precedence

Highest first: managed, command line, `.claude/settings.local.json`, `.claude/settings.json`, `~/.claude/settings.json`. A higher scope overrides single values; permission lists from all scopes are combined. Rules are checked **deny, then ask, then allow**, so an allow never overrides a deny or ask.

### Project configuration (`.claude/settings.json`)

| Setting | Effect |
|---|---|
| `permissions.deny` | `Read` of `.env`, `.env.*`, `*.env`, except `.env.example` and `.env.*.example` |
| `permissions.ask` | `git push`, also after global options such as `--no-pager`, `-C` or `-c`, in Bash and PowerShell |
| `permissions.defaultMode` | New sessions start in `default` mode, subject to the overrides below |
| `disableBypassPermissionsMode` | Bypass mode cannot be entered |
| `disableClaudeAiConnectors` | claude.ai connectors are not loaded in this project |
| `hooks` | The two guards above |

There are no `allow` rules. The `!` exception patterns must stay **after** the deny patterns in the same list.

### Permission mode

Policy during preparation: **default** mode, set as `permissions.defaultMode` in project settings. It sets the starting mode only and does not lock it.

- **Switch this session:** in the terminal CLI press `Shift+Tab` (from auto, one press gives default). In the desktop app use the mode selector under the prompt box.
- **Desktop app:** a mode picked in the mode selector is remembered per folder and outranks the project `defaultMode`. Check the selector when you start a session.
- **VS Code:** does not read `defaultMode` from project settings. A `--permission-mode` flag also overrides it.
- **In auto mode:** deny and ask rules still apply ([docs](https://code.claude.com/docs/en/permission-modes)).

### MCP

Nothing is required for Kisan AI. The claude.ai connectors (Gmail, Calendar, Drive, Docs) are disabled here; accounts stay connected and global settings are unchanged. Servers supplied by the host app are not covered. An IDE server may be useful from Phase 1A.

After disabling, a session may report these connectors as blocked by an organization policy. Comparing `claude mcp list` inside and outside the project showed the project setting is what removes them.

**Context use**, from `/context all` as observed by the user before and after the connectors were disabled:

| Row | Before | After |
|---|---|---|
| Total | 39.4k | 37.8k |
| MCP tools | 7.1k | 6.2k |
| MCP server instructions | 2k | 1.3k |
| Custom agents | not reported | 267 |
| Skills | 6.8k | 6.8k |
| Free space | 327.6k | 329.2k |

Total use was about 1.6k (4.1%) lower, and combined MCP use about 1.6k (17.6%) lower. These are different sessions with rounded figures, so this is not an exact measurement of what the change caused. The connector tools were no longer listed.

## Git conventions (proposed)

- One branch per phase: `phase-1a-nextjs-foundation`.
- [Conventional Commits](https://www.conventionalcommits.org/): `docs:`, `feat:`, `fix:`, `test:`, `chore:`, `refactor:`.
- The first commit on `main` is the Phase 0 documentation baseline. Phase branches start from it.

## Testing

| Type | Covers |
|---|---|
| Unit (Vitest) | Business logic, eligibility rules, validation |
| Component | Interactive UI |
| Integration | Database operations and RLS |
| Contract | AI provider adapters |
| E2E (Playwright) | Critical user workflows |
| Retrieval and generation | See [Evaluation](EVALUATION.md) |
| Security | Prompt injection and access control, see [Security](SECURITY.md) |
| Resilience | Provider timeouts, errors and rate limits |

Automated tests mock AI providers. Live evaluations run separately and deliberately, to preserve free-tier quotas.

## Secrets

Keep secrets in untracked `.env*` files. Commit only `.env.example` with placeholder values.

## Generation and live tests

| Command | Does |
|---|---|
| `npm run test:gateway` | Real gateway against fake providers, no internet, throwaway key |
| `npm run test:ai` | Running gateway: health, authentication, the two aliases |
| `npm run test:ai:live` | **Real provider requests** (8: four per model). Needs `LLM_LIVE_CONFIRM=yes` and both quotas |

To run one case only (one request): `npx vitest run --config vitest.live.config.mts -t 'kisan-chat\W+English .stream: false'`, with `LLM_LIVE_CONFIRM=yes`.

Quotas go in `.env.local` as `LLM_CHAT_QUOTA` and `LLM_BACKUP_QUOTA`, format `rpm=,tpm=,rpd=,tpd=` with `none` where no limit exists. Use the figures from your AI Studio and Groq console, and lower the gateway's `rpm` / `tpm` in `config.yaml` if yours are smaller.

**All three services (2026-12-29):** database start 14–15 s; gateway 29–186 s; containers about 800 MiB in total; no restarts or OOM kills; host free memory 0.06–0.75 GB and commit headroom down to 0.54 GB. Treat this machine as at its limit: close other applications, and expect slow gateway starts.

## Document ingestion

```bash
npm run ingest -- tests/fixtures/ingestion/manifest.json
npm run ingest -- tests/fixtures/ingestion/manifest.json --show-text synthetic-page-en
```

Exit code 0: no entry failed (`review_required` included). 1: at least one failed. 2: nothing ran, including a command that could not be loaded (`load_failed`).

Put real documents in `data/corpus/` (ignored by Git) with a `manifest.json`; paths are relative to it. `tests/fixtures/ingestion/manifest.json` is a working example.

- **Required:** `documentId`, `path`, `format` (`pdf`, `html`, `txt`, `json`), `schemeCode`, `sourceRef` (`https` URL or `synthetic:name`), `documentType`, `language` (`en`, `ml`, `hi`, `mixed`), `jurisdiction` (`central`, `kerala`)
- **Optional:** `issuingAuthority`, `publishedOn`, `effectiveFrom` (`YYYY-MM-DD`). Leave unknown values out.
- **JSON input:** `{"schemaVersion":1,"kind":"faq","items":[{"id","question","answer"}]}` or `{"schemaVersion":1,"kind":"fields","records":[{"id","fields":[{"label","value"}]}]}`, with string values.

The command loads TypeScript through Vite's `runnerImport`, which reads no env files. Recheck it when upgrading Vite. When extraction or preprocessing behaviour changes, update `PARSER_VERSIONS` or `PREPROCESSING_VERSION` in `limits.ts`. `golden.test.ts` records the exact output of the fixtures and fails on a change; update its values and the versions together. It covers only what the fixtures contain.

## Chunking

```bash
npm run chunk -- tests/fixtures/ingestion/manifest.json
npm run chunk -- tests/fixtures/ingestion/manifest.json --max-size 100 --overlap 25
npm run chunk -- tests/fixtures/ingestion/manifest.json --show-text synthetic-page-en
```

Sizes are in graphemes, **not model tokens**. `--max-size` is 100 to 4,000 (default 800); `--overlap` is at most a quarter of it (default: a tenth). It runs ingestion in the same process and writes no file. Exit 0: nothing failed, even if no document was eligible. 1: a document failed ingestion or chunking. 2: bad usage, configuration or manifest, a command that could not be loaded, or an integrity abort.

When the same input and settings can produce different chunks, bump `CHUNKER_VERSION` or `BOUNDARY_POLICY_VERSION` in `chunking/config.ts`. A golden test in `chunk.test.ts` records spans and IDs.

Both commands load TypeScript through `scripts/run-cli.mjs`.
