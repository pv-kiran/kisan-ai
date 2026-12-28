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

## Claude Code hooks (Phase 0.26B)

| Concept | In short |
|---|---|
| Lifecycle event | A point where Claude Code runs your code; `PreToolUse` is before a tool call |
| Matcher | Selects which tool names trigger the hook |
| stdin | The event as JSON |
| stdout | Optional JSON decision; unused here |
| stderr | The reason shown when a call is blocked |
| Exit codes | 0 continues, 2 blocks, others are errors that continue unless `onFailure: "block"` |
| Deterministic enforcement | The same input gets the same answer, regardless of the model |
| Limits | Only the events, tools and patterns you cover |

Details: [Development](DEVELOPMENT.md#claude-code-hooks).

## Claude Code subagents (Phase 0.26C)

| Concept | In short |
|---|---|
| Separate context | The subagent does not see the conversation; it gets what it is handed |
| Delegation | The description and your request decide which agent runs |
| Skill versus subagent | A skill adds instructions to the session; a subagent does work elsewhere and reports back |
| Least privilege | List only the tools the job needs |
| Configured versus enforced | A setting counts as a guarantee only after it is observed to hold |
| Verifying reports | Delegated findings are claims to check, not facts |

Details: [Development](DEVELOPMENT.md#claude-code-subagents).

## Permissions, settings and MCP (Phase 0.26D)

| Concept | In short |
|---|---|
| Precedence and merging | Single values are overridden by higher scopes; permission lists combine |
| Deny, ask, allow | Checked in that order; specificity does not change it |
| Negation patterns | A later `!` pattern carves templates out of a deny |
| Path rules and shell | File rules cover tools and some commands, not every program that reads a file |
| Permission modes | Change what is auto-approved; deny and ask rules still apply |
| Controlled testing | A control run shows that a block comes from the rule under test |
| MCP scope and context | Each connected server adds tools, instructions and risk |

Details: [Development](DEVELOPMENT.md#claude-code-settings-permissions-and-mcp).

## Behavioral verification (Phase 0.26E)

| Concept | In short |
|---|---|
| Configured versus observed | Run the thing; a valid file proves little about behavior |
| Positive control | A restriction result counts only if an unrestricted run succeeds |
| Unavailable, denied, declined | No tool, a blocked call and a model's choice are different guarantees |
| Permissive test mode | Auto-accepting edits in a disposable copy shows whether a skill stops by itself |
| Checking the checker | A string check or a summary can be wrong; read the transcript |
| Side effects of deny rules | A rule can hide more than intended, as with templates in search |

## Next.js foundation (Phase 1A)

Phase 1A has learning milestones 1A.1–1A.7; 1A.6 was the implementation.

| Concept | In short |
|---|---|
| Server Components | The default; the home page ships no client code of its own |
| Separate checks | Build, type check, lint and tests each catch different problems |
| Generated types | `next typegen` makes type checking work on a fresh clone |
| Peer and engine ranges | The newest release is not always installable together |
| Lockfile | `npm ci` reproduces exactly what was tested |
| A test that can fail | Break the behavior once to see the test catch it |
| Tool side effects | A dev server can write files; check `git status` after running it |

### Assessment results

| Milestone | Score |
|---|---|
| 1A.1 | 10/10 |
| 1A.2 | 9/10 |
| 1A.3 | 8/10 |
| 1A.4 | 6/10 (targeted reassessment: 4/4) |
| 1A.5 | 9/10 |
| 1A.6 | Implementation; no assessment |
| 1A.7 | 9/10 |

Original assessments: **51/60 (85%)**. The reassessment is not included in that total. Scores are as reported by the learner.

## Supabase foundation (Phase 1B)

1B.7 was the implementation. The 1B.5 assessment review is **deferred**. 1B.6 was passed with 12/15. Cumulative original assessment score: **76/95 (80%)**, as reported by the learner; Phase 1A accounts for 51/60.

| Concept | In short |
|---|---|
| Privileges and RLS | One limits which commands run, the other which rows they see; test each alone |
| A test that can fail | Loosening the policy on purpose made 5 tests fail |
| Publishable key | Safe for the browser only because RLS and grants do the protecting |
| Request-scoped client | A new server client per request, never shared between users |
| Migrations and seed | A reset rebuilds the same schema and data; timestamps differ |
| Configured is not applied | The loopback option was accepted and then ignored; check the actual ports |
