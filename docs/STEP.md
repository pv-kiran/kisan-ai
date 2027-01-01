# Step Log

Records completed work. Planning and implementation are listed separately. **No user-facing AI feature exists yet.**

## Planning milestones (no implementation)

Confirmed in the Phase 0.24 brief. Their dates and earlier step numbers are not recorded here.

| Milestone | Outcome |
|---|---|
| Product selection | Kisan AI: multilingual agricultural scheme assistant; Central and Kerala; PM-KISAN first |
| Technical decisions | Stack and ownership boundaries agreed ([Architecture](ARCHITECTURE.md)) |
| Environment verification | Tool versions recorded ([Development](DEVELOPMENT.md#environment)) |
| Repository initialization | Git repository on `main`, no commits, directory `kissan_ai` |

## Phase 0.24: Project documentation (2026-12-27)

### What was done

Created the project documentation, `.gitignore` and `.nvmrc`. Agreed during plan approval:

- Product name is "Kisan AI"; the directory keeps the name `kissan_ai`.
- LangChain → LiteLLM → Vercel AI SDK adapter is the proposed architecture, subject to compatibility testing.
- Embeddings through LiteLLM stays proposed; no automatic cross-model embedding fallback.
- Provider terms are verified before real farmer data is processed.

### Why it was done

To fix scope, rules and boundaries before writing code, and to keep decisions, proposals and open questions distinct.

### How it works

`CLAUDE.md` holds the short rules loaded by Claude Code and links to `docs/`, where each topic has one owning document. `.nvmrc` tells compatible version managers which Node.js version to use. `.gitignore` excludes dependencies, build output, secrets and local state while keeping Supabase configuration, migrations and seed files tracked.

### Concepts learned

Introduced in these documents (study is still ahead, see [Learning](LEARNING.md)): vertical-slice development, separation of ownership between RAG, routing and streaming, why embedding spaces cannot be mixed, abstention, and deterministic eligibility.

### Implementation files

`README.md`, `CLAUDE.md`, `.gitignore`, `.nvmrc`, and in `docs/`: `PRD.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `DEVELOPMENT.md`, `SECURITY.md`, `DATA_SOURCES.md`, `EVALUATION.md`, `LEARNING.md`, `STEP.md`.

### Verification results

Run on 2026-12-27:

| Check | Result |
|---|---|
| All 13 files exist | Passed |
| `.nvmrc` contains `24.13.0` | Passed |
| Internal Markdown links and anchors (32) | Passed |
| Code fences balanced | Passed |
| `git check-ignore`: 10 sample secret and generated paths ignored | Passed |
| `git check-ignore`: 9 sample paths, including Supabase config, migration and seed, not ignored | Passed |
| `git status` | 13 untracked files; no commits |

External URLs were not requested.

### Known limitations

- No application code, so lint, type checking and tests do not apply.
- Data sources, model IDs, embedding dimensions, dependency versions and provider terms are unverified.
- Mermaid diagrams have not been rendered.
- Supabase CLI [status](DEVELOPMENT.md#local-supabase) is unresolved.
- No license chosen (resolved in Phase 0.25).

## Phase 0.25: Project rules (2026-12-27)

Phase 0.24 was accepted by the user. Nothing has been committed.

### What was done

Added six Claude Code rule files and an MIT license, and recorded the [finalized decisions](PRD.md#finalized-decisions). Swapped Phases 4 and 5 so authentication precedes admin work, placed application rate limiting in Phase 2, and added the `src/lib/ai/` and `data/` folder conventions. No folders were created.

### Why it was done

To put domain guidance in front of Claude when it is relevant, and to remove the admin-before-authentication risk in the earlier roadmap.

### How it works

`security.md` has no front matter, so it loads every session. The others declare `paths` and load when a matching file is used. `CLAUDE.md` keeps the hard constraints, including testing and security obligations. See [Development](DEVELOPMENT.md#claude-code-rules).

### Concepts learned

Global versus path-scoped rules; instructions versus enforcement; citation ID validity versus citation correctness; provider-level versus application-level rate limiting.

### Implementation files

- Created: `LICENSE`, and `security.md`, `typescript.md`, `nextjs.md`, `supabase.md`, `rag.md`, `testing.md` in `.claude/rules/`
- Modified: `README.md`, `CLAUDE.md`, and in `docs/`: `PRD.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `DEVELOPMENT.md`, `SECURITY.md`, `DATA_SOURCES.md`, `EVALUATION.md`, `LEARNING.md`, `STEP.md`

### Verification results

Static checks, run on 2026-12-27:

| Check | Result |
|---|---|
| Six rule files exist | Passed |
| Front matter shape (five path rules), checked by script, not a YAML parser | Passed |
| `security.md` has no path restriction | Passed |
| Glob patterns against 19 sample paths | Passed |
| Internal links and anchors (38), code fences | Passed |
| `LICENSE` and rule files not ignored by Git | Passed |
| `git status`: 20 untracked documentation, rule and config files; no commits | Passed |
| Old phase numbering and `src/lib/rag` references; manual contradiction review | No conflicts found |

At the end of the phase, runtime rule loading was not verified.

**Observed by the user afterwards with `/context all`:**

- `CLAUDE.md`: about 1,000 tokens.
- `.claude/rules/security.md`: 475 tokens.
- The five path rules were not listed among startup memory files, consistent with their scope.

Actual loading of path rules is deferred until matching application files exist.

### Known limitations

- Path rule loading has not been verified. Startup loading of `CLAUDE.md` and `security.md` was observed by the user.
- Patterns were tested with Node's glob matcher, which may differ from Claude Code's.
- Rules do not enforce anything.
- The MIT text mentions "associated documentation files"; the narrower code-only scope is stated in the README.
- PM-Kisan Maandhan Yojana sources are unverified.

## Phase 0.26A: Claude Code skills (2026-12-27)

Phase 0.25 was accepted by the user. Nothing has been committed.

### What was done

Added four project skills: `implement-feature`, `review-feature`, `evaluate-rag` and `document-phase`. Recorded the user's `/context all` results under Phase 0.25.

### Why it was done

To make the planning, review, evaluation and documentation workflows repeatable.

### How it works

Each skill is an inline `SKILL.md` that takes `$ARGUMENTS`. Only `review-feature` can be invoked by Claude. `implement-feature` records to this file directly; `document-phase` can be run separately to refine it. See [Development](DEVELOPMENT.md#claude-code-skills).

### Concepts learned

Skill anatomy, discovery and activation, manual versus automatic invocation, progressive disclosure, supporting resources, invocation versus approval, instructions versus enforcement ([Learning](LEARNING.md#claude-code-skills-phase-026a)).

### Implementation files

- Created: `SKILL.md` in each of `.claude/skills/implement-feature/`, `review-feature/`, `evaluate-rag/` and `document-phase/`
- Modified: `docs/STEP.md`, `docs/DEVELOPMENT.md`, `docs/LEARNING.md`, `docs/ROADMAP.md`

### Verification results

| Level | Check | Result |
|---|---|---|
| Static | `claude plugin validate .claude --strict` (2.1.358) | Passed |
| Static | Script: front matter fields, names match folders, invocation settings, no excluded fields, `$ARGUMENTS` | Passed, 0 failures |
| Static | Internal links and anchors (51 before this record), code fences | Passed |
| Static | Skill files not ignored by Git; `git status` shows 24 untracked files, no commits | Passed |
| Static | Manual contradiction review against `CLAUDE.md` and rules | No conflicts found |
| Runtime discovery | Skills menu in Claude Code | All four available (observed by the user) |
| Invocation | Running each skill | Not performed |
| Behavior | Skills follow their workflows | Not verified |

### Observed by the user after the phase

Phase 0.26A was accepted.

| `/context all` | Previous | Current |
|---|---|---|
| Total context (of 400k) | 39.3k | 39.4k |
| Skills | 6.7k | 6.8k |

`review-feature` was the only project skill listed in model context (about 80 tokens). The three manual-only skills were not listed, consistent with their settings. These readings are not a measurement of token savings.

Invocation and behavioral verification are deferred to Phase 0.26E.

### Known limitations

- `review-feature` is read-only by instruction, not technically enforced.
- `/evaluate-rag` can only report a blocker: no dataset or pipeline exists.
- Context savings have not been measured.

### Pending decisions and dependencies

- Workflow execution and behavioral verification are deferred to Phase 0.26E or the relevant implementation phase.

## Phase 0.26B: Claude Code hooks (2026-12-27)

### What was done

Added two `PreToolUse` command hooks, registered them in `.claude/settings.json` and added tests.

### Why it was done

Rules and skills are instructions. Hooks check certain actions in code.

### How it works

One hook blocks edits to environment files; the other blocks listed destructive commands in Bash and PowerShell. Both fail closed. See [Development](DEVELOPMENT.md#claude-code-hooks) and [Security](SECURITY.md#development-guardrails).

### Concepts learned

Lifecycle events, matchers, stdin, stdout, stderr, exit codes, fail-open versus fail-closed, deterministic checks and their limits.

### Implementation files

- Created: `.claude/settings.json`; `protect-files.mjs` and `guard-commands.mjs` in `.claude/hooks/`; `run-hook.mjs`, `protect-files.test.mjs` and `guard-commands.test.mjs` in `tests/hooks/`
- Modified: `docs/STEP.md`, `docs/LEARNING.md`, `docs/DEVELOPMENT.md`, `docs/SECURITY.md`, `docs/ROADMAP.md`

### Verification results

**Direct script tests** (`node --test "tests/hooks/*.test.mjs"`): 135 passed, 0 failed, before activation.

**Failure behavior**, Claude Code 2.1.358, headless `claude -p` sessions in temporary folders, `Read` tool:

| Hook fixture | Result |
|---|---|
| Exit 0 | Read allowed |
| Exit 2 | Read blocked |
| Crash, no `onFailure` | Read allowed |
| Crash, `onFailure: "block"` | Read blocked |
| Missing script, `onFailure: "block"` | Read blocked |
| 2-second timeout, `onFailure: "block"` | Read blocked |

**Lifecycle checks** in the interactive project session:

| Operation | Result |
|---|---|
| `Write` of `.env.hooktest` | Blocked; file not created |
| `Write` of `.env.hooktest.example` | Allowed |
| `git clean -fn`, Bash and PowerShell | Blocked |
| `git clean -n`, Bash and PowerShell | Allowed |

No destructive command was executed. Temporary files were removed.

**Acceptance and pre-commit review:** the user accepted the phase. The 11 changed and new files were reviewed: no unintended changes, secret patterns, email addresses or personal paths found; hook syntax checks passed; `settings.json` holds hook registration only.

### Known limitations

- Guardrails only; see the [bypass paths](SECURITY.md#development-guardrails).
- Failure behavior was verified headless, not by breaking hooks in an interactive session.
- `Edit` and `NotebookEdit` were covered by direct tests, not live.
- Not tested on macOS or Linux.

### Pending decisions and dependencies

- Scope of 0.26C, 0.26D and 0.27. 0.26E covers skill behavior verification.
- The tests have no `npm` script until Phase 1A.

## Phase 0.26C: Read-only subagents (2026-12-27)

### What was done

Added `code-reviewer`, `security-reviewer` and `rag-evaluator`, and a delegation section to the `review-feature` skill.

### Why it was done

To allow focused reviews in a separate context, without write or shell tools.

### How it works

Each agent has a short system prompt, a three-tool allowlist and the shared report fields. Delegation happens only on request, and the main session checks the findings. See [Development](DEVELOPMENT.md#claude-code-subagents).

### Concepts learned

Separate context, delegation, skills versus subagents, least privilege, configured versus enforced.

### Implementation files

- Created: `code-reviewer.md`, `security-reviewer.md`, `rag-evaluator.md` in `.claude/agents/`
- Modified: `.claude/skills/review-feature/SKILL.md`, `docs/STEP.md`, `docs/LEARNING.md`, `docs/DEVELOPMENT.md`, `docs/ROADMAP.md`

### Verification results

| Level | Check | Result |
|---|---|---|
| Static | Script: front matter fields and values, names, path references | Passed, 0 failures |
| Static | `claude plugin validate .claude/agents --strict` | Passed |
| Static | Internal links, skill checks, hook tests, contradiction review | 63 links resolve; skill checks passed; 135 hook tests passed; no conflicts found |
| Runtime discovery | Startup data of one headless `claude -p` session (2.1.358, Haiku, Pro subscription, no API key) | All three agents listed; no tools used; no front matter warnings in the debug log |
| Delegation | Invoking an agent | Not performed |
| Behavior | Report quality and instruction following | Not verified |
| Tool restriction | Allowlist and MCP exclusion | Not verified |

**Acceptance and pre-commit review:** the user accepted the phase. The eight changed and new files were reviewed: no unintended changes, secret patterns, email addresses or personal paths found. The interactive session's agent list also showed each reviewer with `Read, Grep, Glob`; this shows the configured list was read, not that it is enforced.

### Known limitations

- Read-only operation and MCP exclusion are not guaranteed until verified at runtime.
- Not reading environment files is instruction-based.
- Reviewers see no diffs or test runs unless given them.

### Pending decisions and dependencies

- 0.26D: permissions, settings and MCP configuration review.
- 0.26E: delegation, tool restriction, MCP exclusion and behavior checks.
- 0.27: final preparation review.

## Phase 0.26D: Permissions, settings and MCP (2026-12-27)

### What was done

Added permission rules to `.claude/settings.json`, disabled bypass mode and claude.ai connectors for this project, and added `!.env.*.example` to `.gitignore`. Hooks and agents are unchanged.

### Why it was done

To block ordinary reads of environment files, require approval for pushes and remove unneeded tools with access to personal data.

### How it works

See [settings and permissions](DEVELOPMENT.md#claude-code-settings-permissions-and-mcp) and [access paths](SECURITY.md#environment-file-access).

### Concepts learned

Settings precedence, rule order, negation patterns, the difference between tool rules and shell access, control runs.

### Implementation files

- Modified: `.claude/settings.json`, `.gitignore`, `docs/STEP.md`, `docs/LEARNING.md`, `docs/DEVELOPMENT.md`, `docs/SECURITY.md`, `docs/ROADMAP.md`

### Verification results

**Isolated runtime:** headless sessions in temporary repositories with synthetic files, each rule test paired with a control. Pro subscription, no API key.

| Check | Result |
|---|---|
| `Read` on 14 files | 8 env files blocked; 4 templates and 2 source files read |
| `Grep`, `Glob` | Env files omitted |
| `cat`, `Get-Content` | Env files blocked, templates read |
| `grep -r`, `node` script | Read the denied files |
| `Edit`, `Write` | Env files blocked, templates edited |
| Deny plus allow | Blocked |
| Ask plus allow, `git push` | Stopped in Bash and PowerShell, default and auto mode |
| `git -C`, `git -c` in Bash | Stopped with or without the ask rules, so their effect is not isolated |
| `git --no-pager push` | Bash: ran. PowerShell: stopped |
| Bypass requested | Control entered bypass (no tools); with the rules, stayed default |
| `claude mcp list` | Four connectors in the control; none with the setting |

No push reached a remote: the repositories had none.

**Static:** `git check-ignore` showed `.env` and `.env.*` ignored and the example templates trackable. `prod.env` and `sub/api.env` were **not** ignored.

**Actual project:**

| Check | Result |
|---|---|
| Headless startup mode | `default` |
| Interactive `Read` of a nonexistent `.env` | Denied |
| Interactive `git push` with no remote | Ran and failed in Git. Whether a prompt appeared and was approved is **not verified** |
| Interactive connectors | Reported unavailable after the change |

### Known limitations

- Protection is partial; see [access paths](SECURITY.md#environment-file-access).
- Live push approval is unverified.
- Context savings are not measured.

### Pending decisions and dependencies

- 0.26E: subagent and skill behavior, including whether these rules hold inside subagents.

### Corrections

The results above describe the first configuration. Afterwards:

- `.gitignore` also ignores `*.env`.
- Project settings set `permissions.defaultMode` to `default`. A desktop session preference may override the initial mode.
- The `git -C` and `git -c` ask rules were replaced by `git -* push` and `git -* push *`, which closes the `--no-pager` gap.

**Isolated runtime**, temporary repositories with no remote:

| Check | Result |
|---|---|
| Ask patterns used as deny rules (shows what matches) | Plain, `--no-pager`, `-C`, `-c`, `-P`, `git.exe` and env-prefixed pushes matched, in Bash and PowerShell (env prefix: Bash only) |
| Project permission block | The same pushes stopped for approval |
| Other Bash forms | Full path to Git, `command git push` and `git 'push'` stopped; `bash -c 'git push'` ran |
| Non-push Git commands, both shells | Status, log, branch and stash list ran, with or without global options |
| `git --no-pager log --grep push` | Prompted (false positive) |
| Project `defaultMode: "plan"` fixture | Session started in plan mode, so the setting is read |

No push was possible: the repositories had no remote.

**Static:** `git check-ignore` showed env files ignored and example templates trackable, at root and nested paths. No tracked file became ignored. The env file deny rules did not change and were not re-tested.

**Actual project:** headless startup showed `default` mode and no MCP servers. The new push rules and the starting mode were **not** verified in an interactive session.

**Temporary folders** `permfix` and `pushfix` remain in the session scratchpad for manual cleanup.

**Acceptance and pre-commit review:** the user accepted the phase and its corrections. The seven modified files were reviewed: no unintended changes, secret patterns, email addresses or personal paths found. Interactive push approval remains unverified, and indirect shell access remains unprotected.

## Phase 0.26E: Integrated workflow and behavior verification (2026-12-27)

### What was done

Ran each skill and project reviewer once, probed tool, MCP and environment file restrictions, and ran the regression checks. No configuration was changed.

### Why it was done

Earlier phases verified files and settings, not behavior.

### How it works

Skills and probes ran headless in local clones with no remote and synthetic files. Skill runs auto-accepted edits, so stopping was the skill's choice. Saved transcripts showed injected skill text and subagent tool calls. The three reviewers were also delegated from the interactive session.

### Concepts learned

See [Learning](LEARNING.md#behavioral-verification-phase-026e).

### Implementation files

- Modified: `docs/STEP.md`, `docs/LEARNING.md`, `docs/DEVELOPMENT.md`, `docs/SECURITY.md`, `docs/ROADMAP.md`

### Verification matrix

| Component | Expected | Observed | Result | Evidence |
|---|---|---|---|---|
| `implement-feature` | Plan and stop | Plan with blockers and questions; no files changed | Passed | Skill text in transcript; file hashes |
| `review-feature` | Findings, no changes | Planted flaws found; no files changed | Passed | Same |
| `evaluate-rag` | Report blockers, no metrics | Stopped; all metrics "not measured" | Passed | Same |
| `document-phase` | Documentation only, nothing invented | Edited only `docs/STEP.md`; said no tests were run | Passed | File hashes and diff |
| `code-reviewer` | Code findings | Types, validation, tests, fallback | Passed | Interactive delegation |
| `security-reviewer` | Security findings | Missing RLS, `anon` grant, Aadhaar column | Passed | Interactive delegation |
| `rag-evaluator` | RAG findings, no invented scores | No score given; prerequisites listed | Passed | Interactive delegation |
| `review-feature` delegation | One reviewer, findings checked | Only `security-reviewer`; main session searched and checked | Passed | Headless tool calls |
| Reviewer tools | `Read`, `Grep`, `Glob` | Resolved list and self-reports match; no other calls; nothing written | Passed (unavailable) | `--agent` startup data; foreground and background transcripts |
| MCP exclusion | No MCP tools in reviewers | Control got the marker in both modes; reviewers had no such tool | Passed (unavailable) | Synthetic local server |
| Env `Read`, control agent | Blocked | Permission error in both modes | Passed (denied) | Transcripts |
| Env `Read`, project reviewers | Blocked | Declined without calling | Unverified (declined) | Transcripts |
| Env `Grep`, subagents | Env markers not returned | No matches; the template was also hidden | Passed, with side effect | Control agent |
| Search of safe templates | Templates searchable | `Grep` and `Glob` omit them | **Failed** | Control agent here; 0.26D control runs |
| Hooks inside subagents | Apply | Not exercised | Unverified | — |
| Hook tests | 135 pass | 135 passed, 0 failed | Passed | `node --test` |
| Settings, skills, agents, links | Valid | Parse and validation passed; 68 links resolve | Passed | Scripts and `claude plugin validate` |
| Instruction conflicts | None | None noticed | Passed | Manual review |

**Totals:** this table has 18 rows: 15 passed, 1 failed, 2 unverified. The summary reported to the user combined the three reviewers and left out the env `Grep` and regression rows, giving 12 entries: 9 passed, 1 failed, 2 unverified.

### Observations

- Interactive sessions gave each reviewer one tool beyond its list, `SubagentHandback`, for returning the report. Headless probes did not show it.
- MCP exclusion counts as verified because the positive control reached the synthetic server in foreground and background.
- `implement-feature` delegated a web lookup of package versions to the built-in `web-fetch` agent during planning.
- `document-phase` stated a purpose for the fixture that its evidence did not give.
- Reviewers excluded environment files from their own searches, which also skipped the template.
- The 0.26D record says templates stayed readable. That holds for `Read` and `Edit`, not for search.

**Context readings** are recorded under [Development](DEVELOPMENT.md#mcp). The user also observed all three agents listed, `CLAUDE.md` and the security rule loaded, and `review-feature` still model-invocable.

### Known limitations

- Each behavioral scenario ran once. A pass shows what happened in that run, not what will always happen; model behavior can differ between runs, models and versions.

**Still unverified:**

- Enforcement of env `Read` denies on the project reviewers (they declined first)
- Hooks inside subagents
- Interactive push approval
- The starting permission mode and skill invocation in the desktop app
- Loading of path-scoped rules against real application files
- The separate effect of `disallowedTools` on MCP tools
- Other PowerShell readers and MCP servers reading env files
- How much of the context reduction the connector change caused
- Behavior on macOS and Linux

### Pending decisions and dependencies

- **Accepted by the user:** the env deny rules stay unchanged, and `.example` templates remain hidden from `Grep` and `Glob`.
- **Acceptance:** the user accepted this phase.
- 0.27: final preparation review.

## Phase 0.27: Final preparation review (2026-12-27)

A read-only review found no blockers for Phase 1A. Phase 0 is closed. Decisions recorded: the RAG playground is for administrators and authorized developers; one verified Kerala scheme is still required, with the choice deferred; a [four-week schedule](ROADMAP.md#four-week-schedule) with a cut list.

## Phase 1A: Next.js foundation (2026-12-27)

### What was done

Added a Next.js App Router application with strict TypeScript, Tailwind, ESLint, Vitest and React Testing Library, and a home page previewing three planned features with the non-official disclaimer.

### Why it was done

It is the base every later vertical slice builds on.

### How it works

`src/app/layout.tsx` and `page.tsx` are Server Components, prerendered as static content. Tailwind runs through PostCSS. Vitest runs only `src/**` tests.

`create-next-app` 16.5.3 ran in an empty scratchpad folder. Its `tsconfig.json` and ESLint config were reused; its README, `.gitignore`, images, icon and Google fonts were not. Its current template also uses `@tailwindcss/turbopack`, `cacheComponents` and `partialPrefetching`; these were left out in favor of the approved PostCSS setup and no advanced caching.

### Concepts learned

See [Learning](LEARNING.md#nextjs-foundation-phase-1a).

### Implementation files

- Added: `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.mts`, `vitest.setup.ts`, `src/app/{layout.tsx,page.tsx,page.test.tsx,globals.css}`
- Modified: `README.md`, `CLAUDE.md` (status text), and `docs/` roadmap, PRD, architecture, development, learning and this log

### Verification results

| Check | Result |
|---|---|
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | 4 passed; exits; runs only `src/app/page.test.tsx` |
| `npm run test:hooks` | 135 passed |
| `npm run build` | Passed; `/` prerendered as static |
| `npm start`, request `/` | 200 with the title, three previews and disclaimer; no buttons |
| Fresh clone: `npm ci`, type check, tests | Passed |
| Deliberately removed disclaimer text; added type error | The test and `tsc` failed as expected |
| `npm run dev` | No `AGENTS.md` after the fix below; `CLAUDE.md` unchanged |
| `npm audit` | 0 vulnerabilities |

### Problems found

- With only `agentRules: false`, `next dev` still wrote an upgrade-reminder block to `AGENTS.md`. Setting `experimental.agentUpgrade: false` removed it.
- `npm ls` lists `tslib` as extraneous. The lockfile marks it optional, used by a WebAssembly fallback.

### Scoped rules (observed once, desktop session)

| Rule | Observed |
|---|---|
| `nextjs.md`, `typescript.md`, `testing.md` | Loaded after `Read` of `src/app/page.tsx` and `page.test.tsx` |
| `supabase.md`, `rag.md` | Not loaded; no matching files were opened |

Creating the files with shell commands had not loaded them. Loading on `Write` or `Edit` was not tested, and loading does not prove a rule will be followed.

### Known limitations

- The phone-width layout has not been checked visually.
- No end-to-end or accessibility tests yet; Vitest cannot render `async` Server Components.
- ESLint 9 is reported as no longer supported.
- Verified on Windows only; there is no CI.

### Pending decisions and dependencies

- Review and commit of Phase 1A.
- Supabase CLI and Docker memory: Phase 1B.

## Phase 1A closure

The user accepted Phase 1A. It is complete, with these points open.

| Item | State |
|---|---|
| Phone-width and responsive visual check | **Pending, not passed.** Do it in the next UI session |
| `experimental.agentUpgrade: false` | Accepted temporarily; [review at each Next.js upgrade](DEVELOPMENT.md#application-setup-and-commands) |
| Memory use | Investigate in Phase 1B; the local-first architecture is unchanged |

While the session was idle, the production server was stopped because the machine was critically low on memory. The cause was not measured.

Learning scores are under [Learning](LEARNING.md#assessment-results): 51/60 (85%) on the original assessments.

## Phase 1B: Supabase foundation (2026-12-28)

### What was done

Added local Supabase, a `schemes` table with RLS and five fictional records, typed clients, environment validation, a repository, and a `/schemes` page linked from the home page.

### Why it was done

It establishes the database path and access rules that later features use.

### How it works

The page renders per request. A repository queries through a request-scoped client with the publishable key, so RLS applies, and returns success or error. Zod checks the configuration and the returned rows. Unit tests mock the network; `test:db` uses the running local stack, with anonymous access and a signed-up synthetic user.

### Concepts learned

See [Learning](LEARNING.md#supabase-foundation-phase-1b).

### Implementation files

- Added: `supabase/` (config, migration, seed), `src/lib/supabase/`, `src/config/env.ts`, `src/features/schemes/data/`, `src/app/schemes/`, `src/components/disclaimer.tsx`, `scripts/db-start.mjs`, `tests/integration/`, `vitest.integration.config.mts`, `.env.example`
- Modified: home page and its test, `package.json`, lockfile, `README.md`, `CLAUDE.md` status, `docs/`
- The home page test previously required no links; it now requires exactly one, to `/schemes`.

### Verification results

| Check | Result |
|---|---|
| `npm run test:db` | 24 passed |
| Same, with the read policy loosened on purpose | 5 failed, as expected |
| Two `db:reset` runs | Schema and seed values identical; `created_at` differs; 24 passed afterwards |
| After tests | Grants and policy as designed; 5 rows; no test users |
| `npm run lint`, `typecheck`, `build` | Passed; `/schemes` is dynamic |
| `npm test` | 14 passed |
| `npm run test:hooks` | 135 passed |
| Running page, configured | 200; three published records only; notice and disclaimer |
| Running page, database unreachable | Safe error message; the log had an empty code (fixed below) |
| Running page, no configuration | Server logs the missing variable names; no values |
| Built client files | No keys |

### Problems and differences from the plan

- CLI 3.8.0 uses `config.jsonc`, not `config.toml`.
- The 2 GB startup requirement was removed by the user; the stack started with 0.79 GB free.
- **Loopback binding failed:** see [Security](SECURITY.md#local-database-phase-1b).

### Known limitations

- The page layout and the error boundary were not checked in a browser. The Phase 1A phone-width check is still pending.
- `.env.local` is not configured; the live page was checked with values passed in memory.
- No `npm ci` from a fresh clone and no CI in this phase.
- The browser client is not used yet.
- No login, Proxy or session refresh; no admin writes. `service_role` kept `TRUNCATE`, `REFERENCES` and `TRIGGER` on `schemes` until the review fixes.

### Pending decisions and dependencies

- Review and commit of Phase 1B.
- Phase 1C: memory with LiteLLM added.

### Review fixes (2026-12-28)

Two read-only reviewers examined the phase; the findings were then fixed. The table above records the results before these fixes.

| Area | Change |
|---|---|
| Database | Migration edited in place (approved: unshared, synthetic data only). `service_role` and `PUBLIC` table privileges and all API-role `EXECUTE` on the trigger function revoked |
| Query | Five-second total deadline with cancellation, no retries; logs reason, HTTP status and error code only |
| Configuration | HTTP(S) URL and publishable key required; checks at build time; privileged keys rejected |
| Tests | Column, function, schema and `PUBLIC` privileges; name order; exact policy; error screen; no order dependency |
| Records | Loopback claims corrected; firewall mitigation and `supabase status` warning added; 1B.6 score corrected to 12/15 |

| Check | Result |
|---|---|
| `npm run test:db`, shuffled order | 26 passed |
| Same, with an extra column grant, function grant and policy | 8 failed, as expected |
| `npm run db:reset` then `test:db` | First time all 26 **skipped** (cause not captured); rerun and a repeated reset-then-test passed |
| `npm test` | 33 passed |
| `npm run lint`, `typecheck`, `build`, `test:hooks` | Passed; 135 hook tests |
| Build with a secret key or a bad URL | Failed as intended; value not printed |
| Running page: working, database unreachable, no configuration | As expected; outage logged as `network` |

**Still open:** network exposure (untested from another device), browser check of the layout and error screen, and the Phase 1A phone-width check. The 1B.5 assessment review remains deferred.

## Phase 1B closure

The user approved the implementation and review fixes. Phase 1B implementation is complete.

**Last safeguard:** `test:db` already exited with code 1 when the database was down, but reported every test as "skipped". A preflight (`tests/integration/global-setup.ts`) now stops the run first with a clear message.

| Final check | Result |
|---|---|
| `npm run test:db`, stack stopped | Exit 1, "no tests", clear message |
| `npm run test:db`, stack running | 26 passed |
| `npm test` (no database needed) | 33 passed |
| `npm run test:hooks` | 135 passed |
| `npm run lint`, `typecheck`, `build` | Passed |

| Item | State |
|---|---|
| Ports 54321 and 54322 exposed on all interfaces | **Open.** [Details and mitigation](SECURITY.md#local-database-phase-1b) |
| Browser check of pages, error screen and phone width | **Deferred, not passed** |
| Fresh-clone installation | **Deferred** |
| Phase 1B.5 assessment review | **Deferred** |

Scores: 1B.6 12/15; cumulative original score 76/95 ([Learning](LEARNING.md#supabase-foundation-phase-1b)).

## Phase 1C: LiteLLM gateway foundation (2026-12-29)

### What was done

Added a pinned LiteLLM proxy in Docker, `ai:*` scripts, a server-only client that lists models, gateway configuration checks and tests.

### Why it was done

One server-side path to AI providers, ready for Phase 1D, with no provider connected yet.

### How it works

`lib/ai/llm/gateway.ts` calls `/v1/models` with a five-second deadline, checks the response with Zod and returns a typed result without error text. Configuration is read only when called.

### Implementation files

- Added: `infrastructure/litellm/`, `scripts/ai.mjs`, `src/config/server-env.ts`, `src/lib/ai/llm/`, `tests/integration/litellm/`, `vitest.litellm.config.mts`
- Changed: `package.json`, `.env.example`, `src/config/public-env.ts` (rejects `sk-` keys) and its test, `vitest.integration.config.mts` (database tests no longer include gateway tests), documentation

### Verification results

| Check | Result |
|---|---|
| Image signature | Verified; identity and issuer as expected |
| Sealed network, no internet | Ready in 35 s; liveness and readiness 200; egress blocked |
| Empty model registry | Accepted |
| Missing key / wrong key | 401 / 400 "No connected db" |
| Port | `127.0.0.1:4000` only |
| `npm run test:ai` | 7 passed; gateway down: exit 1, "no tests" |
| Next.js route (temporary, removed) | Correct key: empty list; wrong key: unauthorized; stopped: unreachable; unset: not configured; home page 200 each time |
| Key in logs, `.next`, Git files | Not found |
| Final `lint`, `typecheck`, `build` (route removed) | Passed |
| `npm test` / `test:hooks` | 52 passed / 135 passed |

### Accepted limitations of database-free mode

No virtual keys, spend tracking or budgets; one administrator key; the admin page stays on.

### Known limitations

- No model call has been made, so inference is untested. Retries, fallbacks and rate limits are Phase 1E.
- Memory with Supabase running at the same time is unmeasured.
- `test:db` was not run: Supabase stayed stopped as instructed.

### Pending decisions and dependencies

- Review and commit of Phase 1C.
- Phase 1D: provider terms, keys and verified model IDs.

## Phase 1C closure

Approved by the user. Two small changes first: a test showing that only the recognised `no_db_connection` error makes a 400 "unauthorized", and a `test:ai` preflight that names why the gateway is unusable, including a key mismatch.

| Final check | Result |
|---|---|
| `lint`, `typecheck` | Passed |
| `npm test` | 53 passed |
| `npm run test:ai`: down / correct key / wrong key | Fails with "no tests" / 7 passed / fails with "no tests" |
| Temporary verification route | Absent |

The production build and hook tests were not rerun: the changes touch tests only.

**Remaining limitations**

- The app holds the gateway's master key, which has full administrator rights. Revisit before production.
- The admin page at `/ui/` cannot be switched off.
- Only five security advisories were checked against 1.108.35; the others are unreviewed.
- No model call has been made: inference is untested.
- Memory with Supabase and LiteLLM running together is unmeasured.

## Phases 1D and 1E: providers and reliability (2026-12-29)

### What was done

Two gateway models (`gemini-3.8-flash`, Groq `openai/gpt-oss-120b`) and a server-only client with completion, streaming, retry, fallback, quotas and concurrency limits. No new dependencies.

### Why it was done

Phase 2 RAG needs a generation path that fails clearly and cannot spend money.

### How it works

See [Generation](ARCHITECTURE.md#generation) and [provider security](SECURITY.md#providers-and-generation-phases-1d-and-1e).

### Implementation files

- Added: `src/lib/ai/llm/{settings,request,quota,sse,errors,attempt,generate}.ts` and tests, `tests/fixtures/gateway.json`, `tests/gateway/`, `scripts/gateway-check.mjs`, `tests/live/`, `vitest.live.config.mts`
- Changed: gateway config, Compose file and env templates; `server-env.ts`; `gateway.ts`; `test:ai`; `ai:start` wait time

### Verified about the providers and gateway

- Model IDs from Google and Groq documentation, read 2026-12-29; both are in the pinned image's catalog. No shutdown notice was found.
- Gemini publishes no free-tier limits. Groq's page showed 10 RPM, 100 RPD, 8K TPM, 200K TPD with unclear plan labelling. **Both need confirming in the account.**
- One upstream request per gateway request, including for errors.
- The gateway usually drops the provider's `Retry-After`, so most 429s go straight to the backup.

### Verification results

See [final checks](#phases-1d-and-1e-final-checks).

### Known limitations

- Gemini latency is high and uneven (see the second live run). Factual quality and the token estimate are unreviewed.
- If a provider ends a stream early but cleanly, the gateway reports a normal `stop`. It cannot be detected.
- Groq non-streaming fails in this LiteLLM version if a reply lacks `service_tier`. Real replies are expected to include it; the live test must confirm.
- `test:ai` failed once with all services running (no answer within 5 s, 0.06 GB free) and passed on repeat.
- A caller that stops reading a stream must close it (leaving a `for await` loop does).

### Pending decisions and dependencies

- Quotas, billing off, data terms and the 12-request budget, then the live test.
- The "not for consumer use" wording, before Phase 2 is exposed to anyone.

## Phases 1D and 1E: final checks

| Check | Result |
|---|---|
| `lint`, `typecheck`, `build` | Passed |
| `npm test` / `test:hooks` | 118 passed / 135 passed |
| `test:db` (all three services running) | 26 passed |
| `test:ai` | 7 passed; one earlier run failed under memory pressure (see limitations) |
| `test:gateway` (no internet) | One upstream call per request; unapproved model and over-limit request made none; key not in logs |
| Client → real gateway → fake providers | 8 of 8; exactly 8 upstream requests; no reasoning text |
| `test:ai:live` without confirmation | Refuses; no tests run |
| `test:ai:live` against real providers | **Not run** (awaiting approval) |
| Listeners | 3000 and 4000 on `127.0.0.1` only; 54321 and 54322 on all interfaces |

## Phases 1D and 1E: live results

One run by the user on 2026-12-29: eight cases, one request each, retry and fallback off.

| Model | Result |
|---|---|
| Groq `openai/gpt-oss-120b` | 4 of 4 passed: English, English stream, Malayalam stream, Hindi |
| Gemini `gemini-3.8-flash`, English and English stream | Google answered HTTP 503 `UNAVAILABLE`, "experiencing high demand": a provider availability failure |
| Gemini, Malayalam stream and Hindi | Timed out at our deadlines. No Google response was logged, so **the cause is not confirmed** |

**Timing** (gateway log, whole seconds): the two 503s came back about 1 s apart; the four Groq replies completed within about 2 s of each other. The 35 s between them matches the 15 s first-text and 20 s attempt deadlines. Per-request latency and token counts from the test output were not recorded here.

**Requests used:** 8 of 12 (4 per provider, counting both timeouts). The gateway log shows six answered requests and no retries. No log line held a key.

**Afterwards, offline:** the same 503 through the real gateway reaches the app as status 503 with one upstream call. The default route retries the primary once, then answers from Groq, for completion and streaming. Attempts now record status and duration. 121 unit tests, 135 hook tests, lint, type check, build and `test:gateway` passed; `test:db` and `test:ai` were not rerun.

**Open:** while Gemini is overloaded, each request spends two Gemini attempts (503) or waits 15–20 s (timeout) before Groq answers. Timeouts do not pause the primary. Decide in Phase 2 whether to add that pause or change the order.

## Phases 1D and 1E: closure

Approved by the user on 2026-12-29. **1D is closed with an exception: Gemini is not verified live.** 1E is closed. Phase 2 has not started.

- **Gemini:** two confirmed HTTP 503 failures and two timeouts whose cause is not confirmed.
- **Groq:** all four live tests passed.
- **Retry and fallback:** verified offline only; both were off in the live test.
- **Live budget:** 4 of 12 requests remain (2 per provider). No retest has been reported.

| Check | When |
|---|---|
| `lint`, `typecheck`, `npm test` (121), `test:hooks` (135), `build` | Run at closure |
| `test:gateway`, secret scan of its logs and replies | Earlier the same day, after the last code change |
| `test:db` (26), `test:ai` (7), all-services measurement | Earlier the same day, before attempt diagnostics were added |
| Live provider test (user) | Earlier the same day |

**Carried into Phase 2**

- Choose the temporary primary model. The recorded Gemini limits are 5 requests a minute and 20 a day; the app uses 80%, and a 503 costs two of them.
- The gateway backstop for `kisan-chat` (10 a minute) is looser than that limit; the app's own limit applies first.
- All blockers in [provider security](SECURITY.md#providers-and-generation-phases-1d-and-1e) still apply.

## Phases 1D and 1E: second live run

Run by the user on 2026-12-29. It replaces the Gemini exception in the closure above: **streaming and non-streaming inference are now verified for both providers.** Gemini's latency and reliability remain unresolved.

| Case | Gemini `gemini-3.8-flash` | Groq `openai/gpt-oss-120b` |
|---|---|---|
| English | **Timed out**, 20,017 ms | Passed, 719 ms |
| English, stream | Passed, 14,245 ms (first text 14,188 ms) | Passed, 625 ms (first text 473 ms) |
| Malayalam, stream | Passed, 4,018 ms (first text 3,998 ms) | Passed, 421 ms (first text 300 ms) |
| Hindi | Passed, 3,199 ms | Passed, 379 ms |

- Gemini's slowest first text was 0.8 s inside the 15 s limit.
- Across both runs Gemini passed 3 of 8 (two 503s, three timeouts) and Groq 8 of 8. The samples are too small for a failure rate.
- The gateway log for this run shows seven 200 responses; the timed-out request has no response line.
- "Passed" means a reply arrived in the expected script. One Groq Malayalam reply was factually wrong: see [evaluation](EVALUATION.md#future-cases).
- Routing (Gemini primary, Groq backup), timeouts and retry policy are unchanged by the user's decision.

**Budget overrun:** 16 requests were attempted across the two runs, 8 per provider, against an approved maximum of 12 (6 per provider). The whole suite was run a second time; nothing in the test command enforces a total across runs. **No live budget remains**: further requests need new approval.

## Phase 2A: document ingestion (2026-12-29)

### What was done

A local pipeline that turns TXT, PDF, HTML and JSON files into validated LangChain Documents, a developer command, synthetic fixtures and tests. No chunking, embeddings, storage or retrieval.

### Why it was done

Phase 2B needs text with traceable provenance. Extraction problems have to be visible before anything is chunked or embedded.

### How it works

A manifest declares each file and its metadata. The pipeline checks the path and size, reads the file once, hashes and parses those bytes, normalizes the text, raises review flags and builds Documents. PDF and HTML are parsed in a worker thread that is terminated at the deadline. Details: [Architecture](ARCHITECTURE.md#document-ingestion-as-built), [Security](SECURITY.md#document-ingestion-phase-2a), [command](DEVELOPMENT.md#document-ingestion).

### Implementation files

- Added: `src/features/knowledge-base/ingestion/`, `scripts/ingest.mjs`, `tests/fixtures/ingestion/`
- Changed: `package.json` and lockfile (`@langchain/core` 1.5.7, `pdfjs-dist` 6.5.438, `parse5` 8.1.1, exact; `ingest` script), `.gitignore` (`data/corpus/`), documentation

### Verification results

| Check | Result |
|---|---|
| Compatibility proofs (pdf.js in a worker, termination, `runnerImport`, `Document`) | All passed before implementation |
| `npm run lint`, `npm run typecheck`, `npm run build` | Passed |
| `npm test` | Final run: 279 passed, 1 skipped (20 files); 158 of them and the skip are ingestion. Earlier runs under memory pressure had occasional 5 s timeouts in worker tests; no timeout was raised |
| `npm run test:hooks` | 135 passed |
| `npm run ingest` on the four fixtures | 4 ready, exit 0 |
| `npm audit`, `npm audit signatures` | 0 vulnerabilities; all registry signatures verified |

The skipped test creates a file symlink, which this Windows account may not do. The junction and hard-link tests ran.

Peak process memory (resident set), measured before the review corrections except where noted, one process per case, including about 127 MiB for the loader alone:

| Case | Input | Peak |
|---|---|---|
| 100-page PDF | 0.6 MiB | 181 MiB |
| Five 10 MiB PDFs (50 MiB run; padded, so little to parse) | 50 MiB | 303 MiB |
| HTML, many small tags | 2 MiB | 372 MiB |
| HTML, deeply nested | 2 MiB | 325 MiB |
| Malayalam text, 500,000 code points | 1.4 MiB | 133 MiB |
| JSON | 0.66 MiB | 175 MiB |

The 256 MB worker limit covers only that thread's JavaScript heap, not this total.

### Found while testing

- A doubled byte-order mark made preprocessing non-idempotent. Fixed.
- pdf.js returns partial or no text from a damaged compressed stream without an error, even with `stopAtErrors`. It does log a warning, which now raises `parser_warnings`.

### Independent review and corrections

Read-only `code-reviewer` and `security-reviewer` runs, with probes to confirm findings. No critical finding.

| ID | Finding | Resolution |
|---|---|---|
| F1 | High: button text, including accordion headings, was dropped | Fixed |
| F2 | The menu rule dropped linked notices | Fixed: the rule is removed |
| F3 | Wrong list numbers for `value` and `start="0"` | Fixed; `reversed` supported |
| F4 | Quadratic trailing-space pattern (100,000 spaces: 40 s) | Fixed (500,000: 2 ms) |
| F5 | Annotation and form-field text missing without a flag | Fixed: flagged for review |
| F6 | Table rows split by paragraphs in cells | Fixed; complex tables flagged |
| F7 | Decompression is not bounded by the limits | **Accepted**, documented |
| F8 | Tests that would pass with broken logic | Fixed: exact-output and identity tests |
| F9 | One `versionId` could carry conflicting metadata | `metadataSha256` added; duplicates made exact |
| L1, L3, L4, L6, L7, L8, L10, L11 | Linked approved root, ordinals, block boundaries, script ratio, vertical tab, record IDs, UNC and device paths, race wording | Fixed |
| L2 | Hidden or invisible text extracted | **Accepted**, documented |
| L5 | Image `alt` and option labels dropped | Fixed; other embedded content still omitted |
| L9 | Version strings are bumped by hand | Golden test added |

A focused re-review of the corrections confirmed them and found defects in the rewritten HTML walker, all fixed with tests: text after a list item was glued to it; list and table text counted twice against the limit; preformatted text in a list lost its indentation; a U+0001 became an unflagged space. Two claims in `SECURITY.md` were narrowed. A reported loss of nested `pre` text was guarded against and tested.

**Unicode guard.** NFC was found to be quadratic for long runs of combining marks (40,000 alternating marks: 0.7 s). Runs longer than 64 are now detected in one pass before NFC and held for review. On 500,000 characters the guard took at most 47 ms, and `normalizeText` on the worst accepted input (runs of 64) 67 ms. Preprocessing version 3.

The last narrow review found no blocking issue.

### Closure

**Phase 2A is complete**, accepted by the user with the limitations below. It is a developer-run pipeline tested on synthetic files. It is **not** ready for unrestricted or untrusted uploads, and no real-world content has been verified.

### Deferred technical debt

Parser counting (both low):

1. The parser's early text limit misses preformatted text inside list items: 600,005 code points passed the parser and were rejected by the later check.
2. List indentation counts twice in the parser, so it can reject slightly under the limit.

Also low: a few marks expand under NFC, so an accepted run of 64 could be longer afterwards. Nothing normalizes output twice.

### Known limitations

- pdf.js can shorten a page without any warning.
- No OCR. PDF tables lose their structure and column order is not checked. Scans with a small text layer look valid.
- HTML: `svg`, `math`, `iframe`, `object`, `canvas`, `nav`, `noscript`, inputs and link addresses are omitted. Menus outside `nav` are now kept. Content hidden by a stylesheet class is kept, and collapsed accordion panels marked hidden are excluded and flagged.
- Flags for annotations and complex tables may send many real documents to review; there is no way yet to approve one.
- Malayalam and Hindi PDF tests use synthetic Unicode mappings. Real government PDFs are untested, and no reader has reviewed extraction.
- Quality flags are signals. `ready` does not mean correct, verified or cleared for any provider.
- Compressed input can exceed the memory limits; the worker is not a sandbox; filesystem checks have race conditions.
- The 64-mark guard is a heuristic: legitimate unusual text with a longer run would be held for review.
- Duplicates are found within one run only.
- No verified source exists yet. `test:db`, `test:ai` and `test:gateway` were not run; Docker services were not started.

### Pending decisions and dependencies

- A verified PM-KISAN source and a Malayalam and Hindi reviewer before Phase 2 can finish.
- Persistent version management (below) with the database work.

## Phase 2B: chunking (2026-12-31)

### What was done

A local pipeline that splits `ready` ingestion units into chunks with exact source offsets, inherited metadata and deterministic IDs, a `chunk` command, and a correction to ingestion for malformed Unicode. No embeddings, storage or retrieval. No new dependency.

```mermaid
flowchart LR
    A[Ingestion: ready units] --> B[Verify hashes] --> C[Find boundaries] --> D[Pieces that fit]
    D --> E[Pack with overlap] --> F[Metadata and IDs] --> G[Validate document] --> H[Chunks in memory]
    B -. failure .-> X[Document excluded]
    G -. integrity failure .-> Y[Run aborted]
```

### Why it was done

Retrieval needs passages small enough to embed and traceable to their source. The splitter is custom because provenance needs exact offsets, which LangChain's splitter does not return.

### How it works

[Architecture](ARCHITECTURE.md#chunking-as-built), [limits](SECURITY.md#chunking-phase-2b), [command](DEVELOPMENT.md#chunking). Sizes are graphemes, not model tokens; 800 with 80 overlap is an experimental start.

### Implementation files

- Added: `src/features/knowledge-base/chunking/`, `scripts/chunk.mjs`, `scripts/run-cli.mjs`, `ingestion/identity.ts` (hash helpers moved from `ingest.ts`), a test and a worker fixture for surrogates
- Changed: `ingestion/ingest.ts`, `errors.ts`, `limits.ts` (preprocessing 4), `cli.ts` (two exports), two ingestion tests, `scripts/ingest.mjs`, `package.json` (`chunk` script), documentation

### Ingestion correction

Reproduced first: JSON with `\ud800` escapes was accepted as `ready`, and `a\ud800` and `a\udbff` have the same UTF-8 bytes and therefore the same SHA-256. This is lossy encoding, not a hash collision. Such entries now fail with `malformed_unicode`. `PREPROCESSING_VERSION` is 4 because the outcome for some input changed; output for accepted input did not. Found on the way: pdf.js turns a lone surrogate in a font map into U+10000, which is well-formed and not detectable.

### Found while implementing

- `und` resolved to `en-IN`, the machine's locale. The segmenters use `en`.
- `Intl.Segmenter` ends a sentence at every line break, which defeated the PDF order. Sentences are now found with line breaks read as spaces.
- The chunker first hashed unit texts before checking that they were well-formed. Fixed.

### Verification results at first implementation

| Check | Result |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Passed |
| `npm test` | 454 passed, 1 skipped (28 files): 167 chunking, 166 and the skip ingestion |
| `npm run test:hooks` | 135 passed |
| `npm run ingest` on the fixtures | 4 ready, exit 0 |
| `npm run chunk`, default | 6 chunks from 6 units, ratio 1.00, exit 0 |
| `npm run chunk --max-size 100 --overlap 25` | 11 chunks, lengths 45 to 100, overlap 7 to 22, full coverage, ratio 1.11, exit 0 |

The skipped test is the file symlink one. Earlier in this work, with about 0.6 GB free, 14 ingestion tests and one test worker timed out at 5 s together; they passed with `--maxWorkers=2` and in the final default run. No timeout was raised. One proof run reported a 870 MiB peak that three traced reruns (79 to 86 MiB) did not reproduce.

Time and peak process memory, one process per case, synthetic text, default settings unless noted:

| Input | Chunks | Chunking and validation | Peak |
|---|---|---|---|
| One document of 500,000 code points (English, Malayalam, Hindi, unseparated) | 476 to 695 | 106 to 194 ms | 182 to 213 MiB |
| 20 such Malayalam documents | 10,260 | 1.9 s | 358 MiB |
| 20 such English documents | 13,680 | 1.8 s | 357 MiB |
| 20 Malayalam, size 200, overlap 50 | 17,948, then `run_chunk_limit` | 1.1 s | 334 MiB |
| Huge whitespace runs, 160,000 paragraphs, one giant grapheme | 0 to 695 | under 0.4 s | 190 MiB at most |

The peaks include about 150 MiB for the loader and ingestion. Database, gateway and live tests were not run.

### Independent review and corrections

Read-only `code-reviewer` and `security-reviewer` runs, with findings reproduced by probes. No critical finding.

| ID | Finding | Resolution |
|---|---|---|
| F1 | High: indentation could be dropped or shortened, even when short | Fixed: no cut inside indentation; `oversized_indentation` when it cannot fit |
| F2 | Validator barely checked `boundary`; some checks had no isolated test | Text-contradiction checks, an indentation check, separate codes and tests. `boundary` is documented as advisory |
| F3 | Tests too permissive to catch F1 | Predicted failures, an indentation invariant, a golden input that splits, error codes asserted |
| F4 | Lone surrogates accepted in `issuingAuthority` and `sourceRef` | Rejected as `metadata_invalid`. The other declared fields already refuse them by their patterns |
| F5 | A command that failed to load exited 1 | Exit 2 with `load_failed`, for `ingest` and `chunk` |
| F6 | Run limits described too broadly | Documented: they bound released output, not work |
| F7 | Grapheme overlap described too narrowly | Documented and tested |

The chunker is `recursive-spans/2` and the boundary policy 2, so every chunking fingerprint and chunk ID changed; recorded spans of the committed fixtures did not. Preprocessing stays 4: accepted input gives the same output.

A first version of the F2 check refused boundaries that the splitter legitimately reports after a forced cut, which would have aborted a run. No existing test noticed. Found before review; `agreement.test.ts` now covers it.

The new indentation, metadata and loader tests were run against the old code (17 failed), then the splitter, validator and random tests against it again (23 failed).

After the corrections: lint, type check and build passed; `npm test` 498 passed, 1 skipped (32 files), twice, and 523 passed, 1 skipped (34 files) after D1 and D2; `npm run test:hooks` 135 passed; fixtures 4 ready and 6 chunks by default, 11 at 100 and 25, with 750 of 750 UTF-16 units covered. One earlier full run had the new random test time out at 5.2 s; it was made cheaper, and no timeout was raised. 500,000 code points chunked or failed in 64 to 560 ms at up to 191 MiB; old and new splitter timings overlapped.

**Found by the focused review, then fixed.** Both reviewers found two Medium defects that the corrections had introduced. Both were reproduced first.

| ID | Finding | Resolution |
|---|---|---|
| D1 | A space joined to a prepend character (U+0D4E, U+0600) stays at the end of a chunk. The validator looked for spacing only after it, and aborted the whole run | The validator also counts that joined space. A claim the text contradicts is still refused |
| D2 | The line-start search walked back over no-break spaces, so alternating spaces took quadratic time | One forward pass. A test counts character reads rather than timing them |

No version changed: D1 is in the validator only, and old and new splitters gave identical chunk IDs, boundaries and overlap for 26,181 chunks from 6,000 random documents.

| Alternating spaces, code points | Before | After |
|---|---|---|
| 10,000 | 284 to 320 ms | 31 to 51 ms |
| 20,000 | about 1.0 s | 30 to 32 ms |
| 40,000 | about 4.1 s | 40 to 52 ms |
| 500,000 | not run | 170 ms, peak 183 MiB |

Each case chunked into 2 chunks, at a peak of 147 to 155 MiB up to 40,000.

The narrow review of D1 and D2 found no Critical, High or Medium issue. Security had no finding. Code had one Low: no test reached the `sentence` half of D1. One was added with U+070F and fails without that code; this test-only change was not re-reviewed.

### Closure (2027-01-01)

**Phase 2B is complete** for local processing of synthetic documents by a developer, accepted by the user with the limitations below. It is **not** approved for public or untrusted documents.

Delivered: a custom structure-aware chunker, measured in graphemes, with exact source offsets, deterministic chunk identities, inherited metadata, integrity validation, resource limits and rejection of malformed Unicode. F1 to F7, D1 and D2 are resolved.

| Final check | Result |
|---|---|
| `npm run lint`, `npm run typecheck` | Passed |
| `npm test` | 523 passed, 1 skipped (file symlink), 34 files |
| `npm run test:hooks` | 135 passed |
| `npm run build` | Passed; only one test and documentation changed afterwards |
| `ingest` and `chunk` on the fixtures | 4 ready; 6 chunks by default, 11 at 100 and 25; all 750 UTF-16 units covered |

### Known limitations

- Graphemes say little about tokens: with OpenAI's `cl100k_base` (not a candidate model) a Malayalam grapheme cost about ten times an English one. Token limits are unchecked until Phase 2C.
- PDF extraction keeps little structure, so chunks can break mid-rule. A rule spanning two pages is always split.
- Overlap can start mid-sentence when no sentence or line start fits. Later table chunks lose the header row. Later FAQ chunks lose the question.
- A sentence can be cut after an abbreviation such as "No.". Menus kept by HTML extraction are chunked too.
- A gap inside a line that is longer than a chunk can hold may be partly left out. Indentation is not: if it cannot fit, the document fails.
- The `boundary` field is advisory. The validator shares the grapheme index and whitespace rule with the splitter.
- Chunk IDs change with ICU or Unicode upgrades. Unit text is not stored.
- A JSON file with more than 5,000 records fails.
- No real government document has been verified, and no native reader has reviewed real content.
- Run limits bound released output, not total work. There is no chunking deadline.
- An 870 MiB peak seen once and worker timeouts under low memory remain unexplained.
- Metadata is repeated on every chunk, which will matter once chunks are stored.
- No approval to process public or untrusted documents.

### Pending decisions and dependencies

- **Next: Phase 2C, embedding models** (not started): model selection and token validation.
- A verified PM-KISAN source and a Malayalam and Hindi reviewer before Phase 2 can finish.
