---
name: review-feature
description: Review a Kisan AI feature or phase for defects, security risks and compliance with its requirements, architecture and project rules. Use when asked to review or audit completed or in-progress project work. Reports findings only.
argument-hint: "[feature, phase or path]"
---

# Review a feature

Target: $ARGUMENTS

If no target is named above, take it from the conversation or the uncommitted changes, and state what you chose.

**Read-only:** do not edit, create or delete files, fix findings, or run commands that change files or state. This is an instruction, not a technical restriction.

## Steps

1. Establish the intended scope from [PRD](../../../docs/PRD.md), [Roadmap](../../../docs/ROADMAP.md) and the approved plan if available.
2. Read the target and the rules in `.claude/rules/` that apply to it.
3. Check what applies:
   - Requirements and scope
   - Architecture ([Architecture](../../../docs/ARCHITECTURE.md)) and project rules
   - Type safety and runtime validation
   - Authentication, authorization and RLS
   - Error handling and reliability
   - Performance
   - Test coverage
   - Documentation consistency
   - AI grounding, citations, privacy and provider cost limits

## Delegation (only when the user explicitly asks)

Otherwise review inline.

- Pick the one reviewer that fits: `code-reviewer`, `security-reviewer` or `rag-evaluator`. Use more than one only if asked.
- Reviewers cannot run commands. Give them the relevant requirements, the changed files, diff information and any existing test evidence, without secrets.
- Check each returned finding against the files before presenting it. Say which were delegated and which you could not confirm.

## Report

Order findings by severity: critical, high, medium, low. For each give:

- File and line
- **Confirmed defect**, **potential risk** or **assumption**
- Evidence
- Impact
- Suggested correction

State what was checked, what was not, and any commands run with their results. If nothing is found, say so without implying the work is proven correct.
