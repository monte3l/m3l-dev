# Harness refresh tracker

<!-- harness-refresh: last-verified=2026-11-30 claude-code-version=2.1.332 -->

Living record of `harness-guidance` (refresh mode) sweeps: the per-facet, per-source state a run diffs against, so each sweep reports what **changed** since the last one instead of rediscovering the whole `.claude/` surface from scratch. Updated **in place** on every run, never as a new dated file.

**First sweep: 2026-11-30**, run by `/customize` for a CLI project on Node with all five baseline agents kept and thorough CI depth. Every claim below was new, so there was no earlier position to compare against.

## Coverage notes

- **Changelog read back to 2.1.331.** The fetch returned only the first 39,916 of 1,421,988 characters. Versions 2.1.332 and 2.1.331 were read verbatim. Versions 2.1.326 to 2.1.330 came from a model-extracted summary and stay unverified, except the 2.1.328 `mcp_tool` `onFailure` entry (confirmed against the raw file). The 2.1.329 summary was wrong: the real entry applies to Code Mode only.
- Sources were restricted to the allowlist in `.claude/skills/harness-guidance/references/official-sources.md`. One agent fetched a non-allowlisted domain by mistake; nothing from it is cited.
- Not read in full: the Claude Code skills page (about 21K characters), the hooks page tail (the last 2K), and the settings-reference tail. Not fetched: the per-model prompting pages and the engineering posts other than the harness-design article.

## Outstanding drift

None. Both hook-behaviour findings were put to the owner and applied on 2026-11-30:

| Finding | Decision | Change |
| --- | --- | --- |
| A PreToolUse hook with no `onFailure` fails open on a crash, timeout or bad output | Applied | `"onFailure": "block"` added to `guard-readonly-bash.mjs` in `.claude/settings.json` |
| `"if": "Bash(git *)"` may not match a `bash -c '...'` wrapper (docs silent) | Applied | `if` removed from `guard-shared-checkout.mjs`, so it sees every Bash call |

Verified after the change: a non-git command passes, a worktree commit passes, and a main-checkout commit is blocked directly and inside `$(...)`. A literal `bash -c '...'` wrapper was not exercised.

## Facet state

| Facet | Last verified | Notes |
| --- | --- | --- |
| `models-tiering` | 2026-11-30 | Pins `claude-haiku-5-5`, `claude-opus-5-5` and `claude-sonnet-5-5` are current and Active. `effort: medium` is valid and is Opus 5.5's default. No official per-role tiering exists. The two sources disagree on Sonnet 5.5's default effort (Claude Code says medium, the platform page says high), so set `effort` explicitly on the deferred writers. |
| `cc-features-settings` | 2026-11-30 | Settings keys, deny syntax, `statusLine`, `env`, `enabledPlugins` and `$schema` are current. Fixed: the CLAUDE.md import must be `@../docs/design.md` from `.claude/CLAUDE.md`, because imports resolve relative to the importing file. `enabledPlugins` installs nothing for collaborators. The `Edit(**/.git/**)` deny may not match inside a linked worktree (inference). |
| `agent-subagent-design` | 2026-11-30 | Frontmatter fields in use are current; `disallowedTools: Agent` is sufficient; `maxTurns: 40` has no official default. Reviewer `tools: Read, Grep, Glob, Bash` matches the official reviewer example. No official guidance on output caps; inline return is the documented default. Agent teams are off. A custom agent named `Explore` collides with the built-in name. |
| `skills-context-engineering` | 2026-11-30 | The skill listing cuts `description` plus `when_to_use` at 1,536 characters, and the listing budget is 1% of the context window. `bin/lib/harness-rules.mjs` enforces the cap and passes. `subagent-rows` follows the documented `@skills-dir` plugin pattern. CLAUDE.md target is under 200 lines. |
| `hooks-lifecycle` | 2026-11-30 | `onFailure` needs v2.1.295 (command, http) or v2.1.328 (`mcp_tool`); unset on PreToolUse means a failure does not block. `timeout` is in seconds. 34 events exist and the project uses three. PreCompact can block and its stdout steers the summary. PreToolUse top-level `decision` is deprecated; no project hook emits it. |

## Candidates not adopted

Recorded so a later sweep does not rediscover them as new: PostToolUse (format and lint feedback), Stop (a completion gate, where `onFailure` has no effect), PreSkillShellCommand, ConfigChange, `isolation: worktree` on the deferred writers, `env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: "1"` as defence in depth, and `disable-model-invocation` for rarely auto-triggered skills (`customize`, `reviewing-dependabot-prs`, `triaging-scan-alerts`).
