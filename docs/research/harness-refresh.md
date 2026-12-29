# Harness refresh tracker

<!-- harness-refresh: last-verified=2026-12-29 claude-code-version=2.1.358 -->

Living record of `harness-guidance` (refresh mode) sweeps: the per-facet, per-source state a run diffs against, so each sweep reports what **changed** since the last one instead of rediscovering the whole `.claude/` surface from scratch. Updated **in place** on every run, never as a new dated file.

**Second sweep: 2026-12-29** (tracker: M3L-409), with the monthly audit of `CLAUDE.md`, the rules, the skills and the agents. One read-only agent per facet, and each claim with repository impact checked again against the file or the page. The machine ran Claude Code 2.1.346.

**First sweep: 2026-11-30**, run by `/customize` for a CLI project on Node with thorough CI depth.

## Coverage notes

- **Changelog 2.1.333 to 2.1.358**: downloaded as a file and filtered for harness terms (hooks, agents, skills, settings, permissions, models, worktrees, compaction). Entries that match none of them were not read.
- Sources were restricted to the allowlist in `.claude/skills/harness-guidance/references/official-sources.md`, plus this repository's own workflows and its live `main` ruleset.
- Skipped in the hooks page: the Stop section and the tail. Not fetched: the per-model prompting pages and the engineering posts.
- `/doctor prompt-audit` is interactive, so it was not run. The two references in `monte3l/.github` (`blueprint/claude-md-reference.md` and `blueprint/claude-code-prompt-reference.md`) were applied by reading. `CLAUDE.md` and the rules needed no change.
- `working-tracker-items` was read, not audited, and the hook code was not reviewed line by line.

## Outstanding drift

| Finding (2026-12-29) | Decision | Change |
| --- | --- | --- |
| `Explore` listed Bash, so Claude Code withheld Grep and Glob on Linux and macOS. All five agents of this sweep reported that they had neither | Applied | Bash removed |
| `Explore` said that it skips `CLAUDE.md`, which only the built-in agent does by default | Applied | `omitClaudeMd: true`, and the text corrected |
| `code-reviewer` said that no lint or test check exists, banned CommonJS everywhere and expected typed errors | Applied | Text matches the repository |
| `silent-failure-hunter` required an error base class that does not exist here | Applied | A plain `Error` with a clear message is accepted |
| `triaging-ci` missed six lanes of `verify.yml`, and its retrigger commit had no `-s` | Applied | Lanes added, `-s` added, and the macOS job cancelled with no steps explained |
| `finishing-work` compared a squash-merged branch with `main`, which lists every commit each time, and named three of the five required checks | Applied | Compares with the pull request's last commit, and names all five |
| `writing-commits` compared with local `main`, and its examples named model versions | Applied | `origin/main`, and a placeholder |
| `reviewing-dependabot-prs` did not know the auto-merge workflow and held grouped updates | Applied | Describes the workflow, and treats the `minor-and-patch` group as minor |
| `harness-guidance` fetched the changelog as a web page, which is cut off, and counted agents and hooks that differ here | Applied | Downloads the file, and names no count |
| The guards do not cover the PowerShell tool, which is opt-in on Linux and macOS | Left open (tracker: M3L-410) | None |
| `subagent-rows` calls `subagentStatusLine` deprecated, but 2.1.323 removed it. Nothing here sets it | Left to groundwork | None |

`Explore`, `silent-failure-hunter`, `reviewing-dependabot-prs` and `harness-guidance` were exact groundwork copies until this change. The next groundwork update (tracker: M3L-415) has to merge them, not replace them.

Applied on 2026-11-30:

| Finding | Change |
| --- | --- |
| A PreToolUse hook with no `onFailure` fails open on a crash, timeout or bad output | `"onFailure": "block"` added to `guard-readonly-bash.mjs` in `.claude/settings.json` |
| `"if": "Bash(git *)"` may not match a `bash -c '...'` wrapper (docs silent) | `if` removed from `guard-shared-checkout.mjs`, so it sees every Bash call |

## Facet state

| Facet | Last verified | Notes |
| --- | --- | --- |
| `models-tiering` | 2026-12-29 | Pins unchanged, by the owner's decision: `claude-opus-5-5` on both reviewers, `claude-haiku-5-5` on `Explore`. Both are [Active](https://platform.claude.com/docs/en/about-claude/model-deprecations), Opus 5.5 until at least 2027-09-22 and Haiku 5.5 until at least 2027-10-07. Opus 5.6 and Sonnet 5.6 are current, at the prices of 5.5. They [need Claude Code 2.1.354](https://code.claude.com/docs/en/model-config), and Opus 5.6 [needs 30-day data retention](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide#data-retention). `bin/lib/harness-rules.mjs` does not list the 5.6 models yet, so a pin to one would warn until groundwork is updated. `medium` is the default effort of Opus 5.5, Opus 5.6, Sonnet 5.6 and Haiku 5.5. No official per-role tiering was found. |
| `cc-features-settings` | 2026-12-29 | Every key in `.claude/settings.json` is current and none was removed. An `Edit` deny rule [covers every built-in tool that edits files](https://code.claude.com/docs/en/permissions). A `Read` deny rule covers `cat` and similar commands, but not every way to read a file. Imports resolve relative to the importing file. The `Edit(**/.git/**)` deny may not match inside a linked worktree (inference). Since 2.1.336 `used_percentage` in the status line counts against the auto-compact window (tracker: M3L-414). |
| `agent-subagent-design` | 2026-12-29 | Frontmatter fields in use are [current](https://code.claude.com/docs/en/sub-agents). `disallowedTools: Agent` stops an agent from starting subagents and does nothing more. Nesting is three layers deep by default. An agent gets Grep and Glob on macOS and Linux [only when its `tools` list leaves Bash out](https://code.claude.com/docs/en/tools-reference#glob-tool-behavior). The two reviewers keep Bash because they need `git diff`, so they search through it. A project agent named `Explore` overrides the built-in one. |
| `skills-context-engineering` | 2026-12-29 | The skill listing cuts `description` plus `when_to_use` at 1,536 characters, and the listing budget is 1% of the context window; both are [configurable](https://code.claude.com/docs/en/skills). `SKILL.md` stays under 500 lines and `CLAUDE.md` under 200. After a compaction the first 5,000 tokens of a skill stay. `$N` in a skill is one digit since 2.1.347; no skill here uses it. `subagent-rows` follows the documented [mod layout](https://code.claude.com/docs/en/plugins/mods/reference). |
| `hooks-lifecycle` | 2026-12-29 | The [event table](https://code.claude.com/docs/en/hooks) has 35 rows and the project uses three. New since the last sweep: `Interrupt` (2.1.335). `onFailure` unset on PreToolUse means that a failure does not block; every guard here sets `block`. A `Bash` matcher also covers Monitor commands (2.1.314) but not PowerShell. `NotebookEdit` is covered by its own matcher. A skill's injected `!` commands reach only `PreSkillShellCommand`; no skill here has one. |

## Candidates not adopted

Recorded so a later sweep does not rediscover them as new: PostToolUse (format and lint feedback), Stop (a completion gate, where `onFailure` has no effect), PreSkillShellCommand, ConfigChange, Interrupt, `env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: "1"` as defence in depth, `permissions.disableBypassPermissionsMode`, and `disable-model-invocation` for rarely auto-triggered skills (`customize`, `finishing-work`, `reviewing-dependabot-prs`, `triaging-scan-alerts`).
