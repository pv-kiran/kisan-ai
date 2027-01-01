# Security and Privacy

These are requirements and planned controls. Implemented so far: the [development guardrails](#development-guardrails) and, for the [local database](#local-database-phase-1b), RLS, explicit privileges and checks on public configuration. Everything else is still planned.

## Threats and planned controls

| Threat | Control | Phase |
|---|---|---|
| Prompt injection via questions or documents | Treat both as untrusted; delimit context; give the model no privileged tools; test with adversarial cases | 2+ |
| Fabricated facts or citations | Abstention; citations resolved from retrieved chunk IDs and verified metadata; correctness evaluated | 2 |
| Poisoned or outdated documents | Verified sources only, provenance, revision tracking, admin review | 2, 5 |
| Unauthorized data access | Supabase RLS on every exposed table, enabled when the table is created; explicit policies and policy tests | In place for `schemes` (1B) |
| Secret leakage | Server-only keys; the Supabase service role key never reaches the browser; `.env*` ignored | 1; public values checked since 1B |
| Exposed LiteLLM proxy | Require a key, bind to localhost in development (verify the real ports: see [1B](#local-database-phase-1b)), pin the image version | 1C |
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
| Gemini | No (read 2026-12-29, not accepted by the user) | [terms](https://aistudio.google.com/docs/terms): free-tier input is used to improve Google products and may be read by humans; 18+; not for consumer use |
| Groq | No (read 2026-12-29, not accepted by the user) | [data](https://console.groq.com/docs/your-data), [agreement](https://console.groq.com/docs/legal/services-agreement): no training without permission; logs up to 30 days; zero data retention available; 18+; not for consumer use |

Applicable Indian data protection obligations, including the Digital Personal Data Protection Act, 2023, also need review before real users are onboarded.

## Cost controls

- Additional API budget: ₹0.
- Never automatically invoke paid APIs, models or fallbacks.
- DeepSeek and Claude stay disabled by default, with no keys configured.
- Confirm that provider accounts have no billing enabled, so that exceeding a quota fails instead of charging.
- When free quotas are exhausted, fail with a clear message.

## User-facing safety

Show that Kisan AI is not official, that eligibility results are indicative, and where to confirm them.

## Development guardrails

[Hooks](DEVELOPMENT.md#claude-code-hooks) and [permission rules](DEVELOPMENT.md#claude-code-settings-permissions-and-mcp) limit some mistakes by Claude Code on a developer machine. They are **not a security boundary** and do not protect the application.

### Protected files

Blocked for `Write`, `Edit` and `NotebookEdit`: `.env`, `.env.*`, `*.env`, ignoring case. Allowed: `.env.example` and `.env.*.example`.

### Blocked commands

| Group | Commands |
|---|---|
| Git | `reset --hard`; `clean` with force; push with force, lease, delete, mirror, `+` or `:` refspec; `branch -D`; `stash drop`/`clear`; `filter-branch`; `filter-repo`; `checkout`/`restore` of `.` |
| Recursive delete | `rm -r`/`--recursive`; `Remove-Item -Recurse` and aliases; `rd`, `rmdir`, `del` with `/s` |
| Docker volumes | `compose down -v`; `volume rm`/`prune`; `system prune --volumes`; `supabase stop --no-backup` |

### Intentional false positives

- Every recursive deletion, including `node_modules` and `.next`.
- Destructive-command dry runs such as `git clean -fn`.
- A heredoc line that starts with a listed command.

When a block is justified, the developer decides and runs the command. Bypassing is not routine practice.

### Known bypass paths

- Shell commands can create, change or delete `.env` files, and can read them by the unprotected paths below.
- Commands inside scripts, `npm` scripts, `bash -c`, `powershell -Command`, `Invoke-Expression`, variables or aliases.
- Other deletion routes: `find -delete`, language APIs such as `fs.rmSync`, a PowerShell pipeline into `Remove-Item` without `-Recurse`.
- Command substitution inside double quotes, and unusual quoting or option forms.
- Unlisted destructive commands, such as `supabase db reset`.
- Other tools, including MCP tools, and anything run outside Claude Code (including `!` commands you type).
- Claude can edit the hooks and `settings.json`; `disableAllHooks` turns them off. Review changes to them.

### Environment file access

Tested with synthetic files on Claude Code 2.1.358 (Windows).

| Access path | Result |
|---|---|
| `Read`, root, nested and uppercase names | Blocked |
| `Edit` and `Write` | Blocked |
| `Grep`, `Glob` | Denied files omitted (documented as best effort). The `.example` templates are omitted too |
| Bash `cat`, PowerShell `Get-Content` | Blocked |
| Templates `.env.example`, `.env.*.example` | Readable and editable, but **not found by `Grep` or `Glob`** |
| Bash `grep -r` over a directory | **Not protected** |
| A script that opens the file | **Not protected** |
| MCP servers, programs outside Claude Code | **Not protected** (documented; not tested) |
| Other PowerShell readers such as `Select-String` | **Not established** |
| Files outside the project directory | Not covered by these rules |
| Subagent `Read` | Blocked for a control agent, foreground and background. The project reviewers declined by instruction, so enforcement was not exercised for them |

### Push approval gaps

- `bash -c 'git push'` is not matched. Other wrappers, scripts, `npm` scripts and Git aliases are likely to slip through too.
- A read-only command after a global option that ends in `push`, such as `git --no-pager log --grep push`, also prompts.
- The prompt has not been confirmed in an interactive project session.
- Ask rules are a prompt, not a block. Force pushes are blocked by the hook.

### Other gaps

- Claude can edit `.claude/settings.json`; review changes to it.

## Local database (Phase 1B)

- **Access:** `anon` and `authenticated` have `SELECT` only on `public.schemes`, and one RLS policy shows published rows. `service_role` and `PUBLIC` have no privileges on the table, and no API role may execute the trigger function. New tables get no automatic API grants (`auto_expose_new_tables: false`), so each migration must grant what it needs.
- **Keys:** the app uses only the publishable key. It has no secret or service-role key.
- **`supabase status`:** it prints secret keys and the database password. Do not share, record or paste its output.
- **Sign-up:** local Auth accepts sign-ups without email confirmation, for tests only. Revisit before any hosted project.
- **Network exposure (open):** ports 54321 (API) and 54322 (database) listen on **all interfaces**, with default local credentials. The loopback option on the Docker network was ignored, and no bind-address setting was found for CLI 3.8.0 ([request](https://github.com/supabase/cli/issues/7974)). On 2026-12-28 Windows Firewall had inbound block rules for the Docker backend on Public networks. **Isolation has not been tested from another device.**
  - Stop the stack when not in use (`npm run db:stop`).
  - Do not allow Docker through the firewall if Windows asks.
  - Never put real data in this database.

### Optional firewall rule

Run it yourself in an administrator PowerShell. It has not been applied or tested here.

```powershell
New-NetFirewallRule -DisplayName "Kisan AI local Supabase - block inbound" -Direction Inbound -Action Block -Protocol TCP -LocalPort 54320,54321,54322 -Profile Any
```

A block rule takes precedence over an allow rule. Limits: the ports keep listening; traffic from WSL distributions may not be filtered; it protects only while the firewall is on; it follows port numbers, so update it if they change. To test, with the stack running, open `http://<computer-IP>:54321` from another device on the same network: any response means reachable, a timeout suggests blocked.

### Public configuration checks

`next.config.ts` rejects, at dev, build and start, supplied values that are not an HTTP(S) URL or an `sb_publishable_` key, and secret or service-role keys under any `NEXT_PUBLIC_` name. Missing values are allowed, so building needs no database. Limits:

- They recognise only `sb_secret_` keys and JWTs naming `service_role`. Other secrets placed in a public variable are not detected.
- They cannot tell whether a well-formed key or URL is the right one.
- Legacy `anon` JWT keys are rejected for the Supabase key variable.
- Plain HTTP is accepted for any host; require HTTPS before hosting.
- Anything already built keeps the values it was built with.

## AI gateway (Phase 1C)

- **Exposure:** published on `127.0.0.1:4000` only, confirmed with `netstat`; not reachable through the computer's Wi-Fi address. The admin web page at `/ui/` cannot be switched off and is reachable from this computer.
- **Image:** pinned by digest; cosign signature verified for identity `BerriAI/project-releaser` and the GitHub Actions issuer. LiteLLM 1.107.0 was compromised in October 2026, so never use a moving tag.
- **Advisories:** 1.108.35 is outside the affected ranges of the five advisories checked. Many others were not opened; check before each upgrade.
- **Outbound:** no provider keys and no models. It started and served requests on a network without internet access. On the normal network, outbound traffic is not blocked.
- **Master key (limitation):** without a database there is one key with full administrator rights, and the app uses it. It is server-only and rejected from `NEXT_PUBLIC_` variables.
- **Before production (required):** revisit gateway authorization. Use restricted keys (needs a database) or keep the gateway on a private network that only the app server can reach, and rotate the key.

## Providers and generation (Phases 1D and 1E)

- **Keys:** `GEMINI_API_KEY` and `GROQ_API_KEY` exist only in the gateway's environment. Next.js holds the gateway key.
- **Allowlist:** two aliases, one free-tier model each. An unknown model is rejected before it leaves the gateway.
- **Cost:** billing must be off on both accounts. The app cannot detect whether it is.
- **Quotas:** generation is refused until each model's limits are configured. Counters are in memory: a restart clears them, each app instance counts alone, and anyone holding the master key can call the gateway directly. The gateway backstop covers requests per minute, and tokens per minute for Groq only.
- **Errors:** callers get categories, never provider text. Model reasoning is discarded.

**Blockers before any real user or public endpoint:**

1. Both providers' terms say the services are not for consumer use. Confirm whether a public farmer-facing app is allowed, or choose another route.
2. Gemini free-tier data use makes it unsuitable for personal data.
3. Per-user and guest rate limits, and distributed quota counting.
4. Redaction of Aadhaar numbers and banking details before anything is sent.
5. Gateway master-key authorization and the admin page.
6. Supabase ports 54321 and 54322 answer on the Wi-Fi address (rechecked 2026-12-29). No project setting fixes this: run `npm run db:stop` when not in use and only on trusted networks. A firewall rule would need approval.
7. Unreviewed LiteLLM security advisories.

## Document ingestion (Phase 2A)

A local developer command; no route or upload reaches it. Ingest only files you chose yourself.

| Limit | Value | How it is counted and enforced |
|---|---|---|
| File size | PDF 10, HTML 2, TXT 2, JSON 1 MiB | Bytes on disk, checked on the open file before a bounded read |
| Manifest | 256 KiB, 20 entries | Before any document |
| Run total | 50 MiB | Bytes read, failed entries included; a file that would pass it is refused |
| PDF pages | 100 | After opening, before any page is read |
| Combining marks in a row | 64 | Checked before NFC; a longer run is held for review, unaltered |
| Text per document | 500,000 Unicode code points | On extracted text: in the parser as it accumulates, then again after normalization. HTML headings, list markers and line breaks count; list indentation counts twice in the parser. The parser's early stop misses preformatted text inside list items, which the check after parsing still rejects; until then only the heap limit and deadline bound it |
| Parser deadline | 30 s | PDF and HTML: the worker is terminated |
| Worker heap | 256 MB | JavaScript heap of the worker only; buffers, native memory and the main thread are not covered |
| Concurrency | 1 | One file at a time |

TXT and JSON loading, hashing and normalization run on the main thread with no deadline. Whitespace handling is linear. NFC takes time that grows with the square of a run of combining marks, so runs longer than 64 are held for review and never reach it. The guard is linear: at most about 50 ms for 500,000 characters.

**These limits are not a ceiling on total memory.** A compressed PDF stream is inflated into buffers outside the JavaScript heap: a 200 KiB file that inflates to 200 MiB peaked at about 600 MiB and was accepted. A file within 10 MiB could exhaust the machine.

- **Worker threads are not a sandbox.** The parser has the process's file and network access. It gets no environment variables and its `fetch` is disabled, which are only precautions. A parser vulnerability would run with your rights.
- **Paths:** the command accepts a manifest only below `data/corpus/` or `tests/fixtures/ingestion/`, reached without any symlink or junction from the project root, and files below the manifest's folder. Traversal, absolute document paths, UNC and device paths (refused before any filesystem call), streams, links and files with a second hard link are refused. These folder rules are applied by the command; a caller of `ingest()` chooses its own manifest.
- **Residual risks:** a file or a folder could be swapped for a link between the checks and the read. A network drive mapped to a letter looks local. A hard link removed after it was made, or a copy, looks like an ordinary file.
- **Content:** no PDF rendering, XFA or script execution; no HTML JavaScript; no URL is fetched. Instructions inside documents are plain text and stay untrusted in later phases.
- **Telemetry:** `@langchain/core` includes LangSmith code. Ingestion only constructs `Document` objects, and the command removes `LANGSMITH_*` and `LANGCHAIN_*` variables. A test with tracing switched on saw no connection or request. Recheck when later phases use LangChain runnables, which can be traced.
- **Logs:** output has IDs, statuses, codes and hash prefixes, never document text. `--show-text <documentId>` prints one document, with control and direction-override characters replaced; it is for checking extraction by eye.
- **Extraction can be wrong while `ready`:** HTML hidden by a stylesheet or by inline styles other than `display:none` and `visibility:hidden` (for example zero opacity, zero font size or off-screen placement), and invisible or white PDF text, are extracted as normal text. A scanned page with a small text layer, such as a page number, looks valid. pdf.js can lose text from a damaged file without any warning. Real Malayalam and Hindi government PDFs are untested.
- **Before untrusted uploads or automated sources:** evaluate process isolation, filesystem and network restrictions, decompression controls and enforceable memory limits. None exists now.
- **Malformed Unicode:** lone surrogates fail the entry, in extracted text, record IDs and declared metadata (`metadata_invalid`). pdf.js can turn a broken font map entry into a different, valid character, which no check detects.
- **Not covered:** Aadhaar and banking redaction. Inputs must be scheme documents without personal data ([checklist](DATA_SOURCES.md#pre-ingestion-checklist)).

## Chunking (Phase 2B)

A local developer command over ingestion results. It inherits the ingestion restrictions and adds no network access, storage or new dependency.

| Limit | Per document | Per run |
|---|---|---|
| Chunks | 5,000 | 20,000 |
| Output graphemes, overlap included | 750,000 | 12,000,000 |
| Output UTF-16 units, overlap included | 1,500,000 | 24,000,000 |

Also: a chunk holds at most the configured graphemes (100 to 4,000, default 800) and 8 times as many UTF-16 units; a document's input at most 500,000 code points; one unit's source metadata at most 4,096 UTF-16 units, because it is repeated on every chunk. Limits are checked before each chunk is created. A document over a limit releases nothing; after a run limit, the remaining documents fail too.

- **What the run limits bound:** released output, not work done. A document that fails releases nothing and adds nothing to the run totals, although it used processing time and memory. There is no chunking deadline and no memory ceiling of its own; documents are processed one at a time on the main thread, bounded by the input limits. This suits developer-run processing of local synthetic files. Unrestricted or public document processing needs further safeguards first.
- **Computational workload** is bounded only indirectly, by the input limits. Line starts are indexed in one forward pass, after a quadratic search was found and replaced. That is not a claim that the whole chunking algorithm is linear.
- **What is verified:** source offsets, content, order, sizes, overlap, coverage, indentation and identities. The `boundary` field is advisory.
- **Indentation that cannot fit** fails the document with `oversized_indentation`.
- **Why a UTF-16 ceiling:** one grapheme can be arbitrarily long (a letter followed by thousands of joiners). Such a grapheme fails the document with `oversized_grapheme`; it is never cut.
- **Fail closed:** an integrity failure means a bug and aborts the whole run with no output.
- **Logs:** counts, lengths, identities and codes only. `--show-text <documentId>` prints one document's chunks with control characters replaced.
- **Not a clearance:** a valid chunk is still `unreviewed` and is not approved to be sent to an embedding provider or shown to the public.
