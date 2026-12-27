---
name: evaluate-rag
description: Evaluate Kisan AI retrieval and generation quality offline, reporting only measured results.
argument-hint: "[retrieval | generation | citations | multilingual | safety]"
disable-model-invocation: true
---

# Evaluate RAG quality

Target: $ARGUMENTS

If no target is named above, ask, or cover whatever the existing pipeline supports and say which.

Follow [Evaluation](../../../docs/EVALUATION.md) for metrics and method.

## Steps

1. Find the evaluation dataset and implementation.
2. Check that expected answers and source documents have provenance that meets [Data sources](../../../docs/DATA_SOURCES.md).
3. **If the pipeline, a verified dataset or required code is missing, report the blocker and stop.** Do not create substitutes or estimate results.
4. Choose the applicable metrics.
5. Run existing deterministic scripts, offline or with mocked providers. Mocked runs check the pipeline, not model quality; label them so.
6. Report what the run supports: Recall@K, Precision@K, MRR; grounding, citation ID validity, citation correctness, abstention; results per language.
7. Report failure cases and suggested improvements. Mark judgments that still need human review.

State the configuration, dataset version, commands and date. Mark unmeasured metrics as not measured.

## Live provider calls

Not allowed unless all of these hold:

- The user explicitly approves this run, after seeing the estimated number of calls.
- Free-tier availability is verified and billing is not enabled.
- Privacy requirements in [Security](../../../docs/SECURITY.md) are met.
- The call count is capped.

Never call a paid API or enable a paid fallback.
