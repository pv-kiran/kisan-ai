---
name: document-phase
description: Record or refine the documentation of a Kisan AI phase from evidence, separating completed, planned and deferred work.
argument-hint: "[phase]"
disable-model-invocation: true
---

# Document a phase

Phase: $ARGUMENTS

If no phase is named above, ask which one.

## Steps

1. Gather evidence: repository state, changed files, command output, the approved plan and what the user reported.
2. Add or update the phase record in [STEP](../../../docs/STEP.md), without duplicating an existing one:
   - What was done
   - Why it was done
   - How it works
   - Concepts learned
   - Implementation files
   - Verification results (commands run and actual results)
   - Known limitations
   - Pending decisions and dependencies
3. Update other documents only where this phase made them inaccurate. Link rather than repeat.

## Accuracy

- Label completed, planned, proposed and deferred items as such.
- Attribute results the user observed to the user.
- If something was not run or cannot be confirmed, say so. Never invent results, metrics, source verification or implementation details.
- Do not change finalized requirements or architecture without explicit approval.
- Edit documentation only.
