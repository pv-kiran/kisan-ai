# Product Requirements

Nothing here is implemented yet. Product scope and MVP features are **finalized**; acceptance criteria are **proposed** and refined in each phase.

## Problem

Scheme information is spread across portals, guidelines and circulars, changes over time, and is often not in the reader's language. Farmers need to find relevant schemes, understand the conditions and know where each statement comes from.

## Users

| User | Needs |
|---|---|
| Farmer | Plain-language answers in their language, with sources |
| Family member | Help a farmer find and understand schemes |
| Administrator | Add, update and retire knowledge base documents |
| AI developer (authorized) | Experiment with retrieval and measure quality |

## MVP features

| # | Feature | Proposed acceptance criteria | Phase |
|---|---|---|---|
| 1 | AI chat | Streams answers; every factual claim about a scheme cites a retrieved source; abstains without evidence | 2–3 |
| 2 | Scheme explorer | Browse and view schemes with source and revision date | 5 |
| 3 | Eligibility checker | Same inputs give the same result; shows the rule and source behind each outcome; supports "cannot determine" | 6 |
| 4 | Scheme comparison | Side-by-side fields from verified data; missing values shown as unknown | 6 |
| 5 | Admin dashboard | Only administrators can manage documents; ingestion status and provenance visible | 5 |
| 6 | RAG playground | Compare retrieval settings against an evaluation set; only administrators and authorized developers can use it | 8 |
| 7 | Authentication and profiles | Users see only their own profile; only necessary fields are collected | 4 |

## Languages and coverage

English, Malayalam and Hindi. Central government and Kerala schemes. The knowledge base starts with PM-KISAN. The second scheme is PM-Kisan Maandhan Yojana; comparison is not built until its official sources are verified.

## Finalized decisions

| Topic | Decision |
|---|---|
| Guest chat | Public access, with server-side rate limits and abuse prevention. Closed to real users until [provider terms](SECURITY.md#privacy) and abuse controls are verified |
| Second scheme | PM-Kisan Maandhan Yojana, subject to source verification |
| Kerala coverage | At least one verified Kerala scheme; selection deferred |
| RAG playground access | Administrators and authorized developers only, checked on the server |
| Deployment | Local-first; cloud hosting evaluated later |
| Additional AI API budget | ₹0 |
| License | MIT, original application code only |
| Multilingual evaluation | Human review combined with automated evaluation |
| Admin | Authentication and authorization come first |
| Citations | Resolved from retrieved chunk IDs and verified metadata; correctness evaluated separately from ID validity |
| Database | RLS with explicit policies from table creation |
| Data | Synthetic only until provider privacy terms are verified |

## Non-goals

- Acting as, or appearing to be, an official government service
- Guaranteeing eligibility, approving benefits or submitting applications
- Collecting Aadhaar numbers or banking credentials
- Letting an LLM decide eligibility
- Paid APIs or paid fallback models

## Open questions

- Which Kerala scheme? Deferred; decide before Phase 5.
- Is voice input needed later? It is not in the MVP.
- Who performs the human review of Malayalam and Hindi answers?
