---
name: implement-feature
description: Plan and build one approved Kisan AI feature as a vertical slice, explaining concepts first and stopping for approval before any change.
argument-hint: "[feature or phase]"
disable-model-invocation: true
---

# Implement a feature

Requested: $ARGUMENTS

If nothing is named above, or it is ambiguous, ask which feature or phase.

**Running this skill is not approval to implement.** Project rules and `CLAUDE.md` apply throughout.

## Plan (change nothing)

1. State the feature and what is in and out of scope, using [PRD](../../../docs/PRD.md) and [Roadmap](../../../docs/ROADMAP.md). Say if a dependency or gate blocks it.
2. Read the relevant parts of [Architecture](../../../docs/ARCHITECTURE.md) and [Development](../../../docs/DEVELOPMENT.md).
3. Inspect the existing code and dependencies.
4. Explain the concepts and architectural decisions involved.
5. Present a concise plan: files, layers, tests, new dependencies, risks, open questions.
6. **Stop and wait for explicit approval.** A question or a partial answer is not approval.

## Build (only after approval)

7. Implement only the approved scope, as a slice through the layers it needs. If the scope must change, stop and ask.
8. Add the relevant tests and run them.
9. Run the applicable lint and type checks.
10. Review security and architecture implications.
11. Update the affected documents, including the phase record in [STEP](../../../docs/STEP.md) with the headings used there.
12. Report changed files, commands run with actual results, limitations and unresolved decisions.

Do not commit, push, install unapproved dependencies or start the next phase without explicit approval.
