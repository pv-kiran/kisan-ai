# Security and Privacy

These are requirements and planned controls for the application; none is implemented yet. The only controls in place are the [development guardrails](#development-guardrails).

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
