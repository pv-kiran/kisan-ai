# Security and Privacy

These are requirements and planned controls. None is implemented yet.

## Threats and planned controls

| Threat | Control | Phase |
|---|---|---|
| Prompt injection via questions or documents | Treat both as untrusted; delimit context; give the model no privileged tools; test with adversarial cases | 2+ |
| Fabricated facts or citations | Abstention; citations resolved from retrieved chunk IDs and verified metadata; correctness evaluated | 2 |
| Poisoned or outdated documents | Verified sources only, provenance, revision tracking, admin review | 2, 5 |
| Unauthorized data access | Supabase RLS on every exposed table, enabled when the table is created; explicit policies and policy tests | From first table |
| Secret leakage | Server-only keys; the Supabase service role key never reaches the browser; `.env*` ignored | 1 |
| Exposed LiteLLM proxy | Require a key, bind to localhost in development, pin the image version | 1C |
| Provider quota exhaustion | RPM/TPM limits, timeouts, bounded retries | 1E |
| Public chat abuse | Application-level server-side rate limits and input size limits | 2 |
| Unprotected admin access | Authentication and authorization built before any admin feature | 4, 5 |
| Unsafe model output | Validate structured output with Zod; render as untrusted content | 2 |
| Malicious uploads | Restrict type and size; admin only | 5 |

## Privacy

- Never request or store Aadhaar numbers or banking credentials. Plan input checks that detect and redact them in free text, since users may paste them anyway.
- Collect only the profile fields that eligibility rules need.
- Send providers no unnecessary personal information.
- Do not log prompts containing personal data.

**Gate before real farmer data:** verify each provider's current free-tier data-handling terms (training use, retention, human review, region). Free tiers can differ from paid tiers. Record the source, date checked and result here. Until then, use synthetic data only. Guest chat is planned as public, but stays closed to real users until this gate passes and abuse controls are verified.

| Provider | Terms checked | Result |
|---|---|---|
| Gemini | No | — |
| Groq | No | — |

Applicable Indian data protection obligations, including the Digital Personal Data Protection Act, 2023, also need review before real users are onboarded.

## Cost controls

- Additional API budget: ₹0.
- Never automatically invoke paid APIs, models or fallbacks.
- DeepSeek and Claude stay disabled by default, with no keys configured.
- Confirm that provider accounts have no billing enabled, so that exceeding a quota fails instead of charging.
- When free quotas are exhausted, fail with a clear message.

## User-facing safety

Show that Kisan AI is not official, that eligibility results are indicative, and where to confirm them.
