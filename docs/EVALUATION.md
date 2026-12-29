# Evaluation

Proposed method. **No evaluation has been run and there are no results.**

## Dataset

A versioned set of questions, starting in Phase 2, each with: language, expected relevant chunks, reference answer, and whether the system should abstain. Include:

- English, Malayalam and Hindi versions of the same questions
- Mixed-language and transliterated questions
- Unanswerable and out-of-scope questions
- Questions where an old revision would give the wrong answer
- Prompt injection attempts

Relevance labels must survive re-chunking, so label source passages rather than chunk IDs alone. Translations need review by someone who reads the language.

## Retrieval metrics

| Metric | Meaning |
|---|---|
| Recall@K | Share of relevant passages found in the top K |
| Precision@K | Share of the top K that is relevant |
| MRR | Mean of 1 / rank of the first relevant result |

Report per language, not only the average. Compare embedding models on the same corpus, chunks and questions, each in its own vector space.

## Generation metrics

| Metric | Question |
|---|---|
| Faithfulness | Is every claim supported by the retrieved context? |
| Relevance | Does the answer address the question? |
| Citation ID validity | Does each ID match a retrieved chunk with verified metadata? (deterministic check) |
| Citation correctness | Does the cited passage support the claim? (judged separately) |
| Abstention accuracy | Does it abstain when it should, and only then? |

Multilingual evaluation combines automated checks with human review. An LLM judge may assist but does not replace the reviewer, especially for Malayalam and Hindi.

## Method

1. Record the baseline (semantic retrieval only).
2. Change one variable at a time.
3. Record configuration, dataset version, models, date and scores.
4. Keep a change only if it helps without unacceptable cost in latency, quota or another language.

Live runs are manual and quota-aware. Regular tests use mocks. BGE-M3 and multilingual E5 may not run well locally on this machine; how to evaluate them at ₹0 is unresolved.

## Results

None yet.

## Generation smoke tests (Phase 1D)

`npm run test:ai:live` sends one short synthetic English, Malayalam and Hindi prompt and records latency, usage and the estimated versus reported input tokens. It checks the script of the reply, not its quality. First run: 2026-12-29, [results](STEP.md#phases-1d-and-1e-live-results). Offline runs use fixed fake text and say nothing about model quality.

## Future cases

Observed failures to include in the multilingual set. A language-script check does not catch them.

| Date | Model | Prompt | Failure |
|---|---|---|---|
| 2026-12-29 | Groq `openai/gpt-oss-120b`, Malayalam, streaming | `നെൽകൃഷിയെക്കുറിച്ച് ഒരു ചെറിയ വാക്യം മലയാളത്തിൽ എഴുതുക.` (one short Malayalam sentence about rice farming) | Claimed that rice cultivation provides meat, milk and skin |

Recorded from the user's review; the full reply text was not saved. Expected: factually correct statements about rice farming, judged by a Malayalam reader.
