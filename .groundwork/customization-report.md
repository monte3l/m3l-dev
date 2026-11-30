# Customization report

Run on 2026-11-30 by `/customize` (adopt mode, groundwork 1.6.2, inventory schema 6), in the worktree `customize-adopt`.

> [!IMPORTANT]
> Nothing is committed. The changes are staged on the branch `worktree-customize-adopt`. Before merging, delete the untracked `.groundwork/` and `.claude/skills/` in the main checkout, or git will refuse to overwrite them.

## Interview answers

| Question | Answer | How |
| --- | --- | --- |
| Project kind | CLI | Corrected: asked cold, because the repo has no `package.json`, `exports` map, `bin` or plugin manifest to infer from |
| Runtime target | Node | Confirmed |
| Tests mandatory in the pre-push gate | Yes | Confirmed. Recorded now, applied when a gate exists |
| CI depth | Thorough | Confirmed |
| Agents kept | All five | Confirmed. Three installed now, two deferred |

## What Step 0 found that the CLI report missed

- `.claude/CLAUDE.md` exists. The survey looked only for a root `CLAUDE.md`.
- `require-signoff.sh` is a registered hook, and the survey counts only `.mjs` files.
- The repo has no TypeScript project at all, so 47 of the 63 staged baseline files did not apply.
- `verify.yml` failed on purpose, so the project had no working gate. This pull request wires three lanes into it (see Round 1).
- `SECURITY.md` says CodeQL runs in CI, but no workflow file runs it. That turned out to be GitHub's default setup: the pull request checks show `CodeQL` and `Analyze (javascript-typescript)` passing.
- The project's `guard-secret-writes.mjs` is newer than the baseline's: it also guards Bash. The baseline copy covers only Write and Edit.

## Conflicts

All eight were kept as the project has them. Only `.claude/settings.json` was merged, add-only.

| File | Resolution |
| --- | --- |
| `.claude/hooks/guard-git-push-signed.mjs` | Kept. Differs from the baseline only by an SPDX header |
| `.claude/hooks/guard-secret-writes.mjs` | Kept. The project's copy is stricter on Bash |
| `.claude/settings.json` | Merged: `permissions.deny`, pack hooks, `statusLine`, `env`, six `enabledPlugins` |
| `.github/dependabot.yml` | Kept |
| `.github/dependency-review-config.yml` | Kept. It lists `@img/sharp-*`; Vitest will need the baseline's `lightningcss*` entries added later |
| `.github/workflows/dependency-review.yml` | Kept |
| `.node-version` | Kept at 24. The baseline pins 26, which contradicts `README.md` |
| `README.md` | Kept |

## Round 1: what changed

- **Added from the baseline (16 files):** `.gitignore`, `Explore`, `silent-failure-hunter`, `code-reviewer`, the skills `finishing-work`, `harness-guidance` (with its source list), `writing-commits` and `triaging-ci`, six `bin/` files and `docs/research/harness-refresh.md`.
- **Packs installed (3):**

| Pack | What it wired |
| --- | --- |
| `github` | Three `gh` skills: `watching-pr-checks`, `reviewing-dependabot-prs`, `triaging-scan-alerts`. No wiring. `triaging-scan-alerts` finds nothing until CodeQL default setup is on |
| `harness-extras` | `guard-readonly-bash` (PreToolUse), `write-compact-handoff` (PreCompact) and `reinject-compact-handoff` (SessionStart). `guard-shell-portability` was already identical and registered |
| `statusline` | `statusline.mjs`, `statusline-layout.mjs` and the `subagent-rows` mod; the top-level `statusLine` key (it was absent) |

- **`verify.yml` wired (added after the first CI run):** the placeholder `checks` job is replaced by three lanes, `docs`, `harness` and `node-version`, each a job of its own running `node design/source/docs-kit/build.mjs --check`, `node bin/check-harness.mjs` and `node bin/check-node-version.mjs`. The `verify` job's `needs` lists all three. `README.md`, `.claude/CLAUDE.md` and the `triaging-ci` skill were updated to match. The harness grader skips its `claude plugin validate` relay in CI because the CLI is not installed there.
- **Side edits:** `docs.config.mjs` excludes `docs/research/**` and `.groundwork/**`, because the docs kit fails on a tracked Markdown file that is neither a page nor excluded. `.claude/CLAUDE.md` lists the commands that exist.
- **`.gitignore`:** tracks the two reports, the installed-packs ledger, the lock, `answers.json` and `base/`, and ignores the rest of `.groundwork/`. Also ignores `_site/` and `.claude/settings.local.json`.

## Dropped (`round1.dropped`)

| What | Why |
| --- | --- |
| Root `CLAUDE.md` | Would sit beside `.claude/CLAUDE.md` |
| `ci.yml` | Would add a second check named `verify`; every lane calls pnpm |
| `security-audit.yml` | Runs `pnpm audit`; there is no pnpm lockfile |
| `package.json`, tsconfigs, eslint, prettier, knip, commitlint, vitest, lefthook, `src/`, `tests/` | A pnpm and TypeScript project the repo does not have; the roadmap starts with mise |
| `bin/verify.mjs`, `verify-steps`, `check-exports`, `check-toolchain`, `toolchain-rules`, `lint-commit`, `strip-claude-trailers`, `protected-paths` | Each calls pnpm, grades a TypeScript toolchain, or needs a hook runner that does not exist |
| Seven guards and hooks for `src/`, TypeScript and pnpm | They assume a layout the repo lacks; `guard-shared-checkout` already covers branch isolation |
| `.claude/rules/*`, `starting-work`, `creating-prs`, `typescript-guidance`, `typescript-refresh.md` | Scoped to `src/` and `tests/`, or pnpm gates |
| `test-author` and `code-implementer` | **Kept by decision, deferred:** both assume Vitest, pnpm and `src/`. Install once a `package.json` exists, and set `effort` explicitly |
| Packs `licensing` and `publishing` | Fresh-mode only, never auto-installed in adopt mode. Both are recommended for a CLI. Copy `.groundwork/packs/<name>/files/` by hand without the `.staged` suffix if wanted |

## Round 2: guidance sweep

**`harness-guidance` (first sweep, 2026-11-30, Claude Code 2.1.332):** five facets researched against the Anthropic allowlist. Tracker: `docs/research/harness-refresh.md`, `last-verified=2026-11-30`, no outstanding drift.

**`typescript-guidance`: skipped.** It is not installed (no TypeScript project), so no `typescript-refresh.md` was written and its tracker does not exist. The `gaps` mode was not offered for the same reason.

### Where the findings disagreed with what Round 0 and 1 shipped

| Finding | Source | Applied |
| --- | --- | --- |
| `@docs/design.md` in `.claude/CLAUDE.md` resolves relative to that file, so it pointed at a path that does not exist | code.claude.com memory docs | Yes: `@../docs/design.md`. The design doc appeared in session context afterwards, which it had not before |
| `guard-readonly-bash` had no `onFailure`, so a crash let the call through; it is the only thing keeping the reviewers read-only | code.claude.com hooks reference | Yes, after the owner chose apply: `onFailure: "block"` |
| `guard-shared-checkout`'s `if: "Bash(git *)"` may not see a `bash -c '...'` wrapper; the docs are silent | code.claude.com hooks reference | Yes, after the owner chose apply: the `if` was removed |
| `enabledPlugins` installs nothing for collaborators | code.claude.com plugin docs | Documented as a Gotchas line in `.claude/CLAUDE.md` |
| The changelog summary for 2.1.329 said a PreToolUse error no longer refuses a call; the real entry applies to Code Mode only | raw changelog, via the hooks agent | The underlying default (fail open without `onFailure`) is unchanged and was already true |

### Not adopted, recorded in the tracker

PostToolUse, Stop and ConfigChange hooks, `isolation: worktree` on the writers, `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`, and `disable-model-invocation` for rarely used skills.

### Coverage limits

The changelog fetch returned 40K of 1.4M characters, so entries for 2.1.326 to 2.1.330 are unverified. One agent fetched a non-allowlisted domain by mistake and cited nothing from it. The skills page and the hooks page tail were not read in full.

## Verification

| Check | Result |
| --- | --- |
| `node bin/check-harness.mjs` | 41 structural checks pass, rubric 100% over 42, `claude plugin validate` clean |
| `node design/source/docs-kit/build.mjs --check` | Passes, with the new files tracked |
| `node bin/check-node-version.mjs` | All 15 workflows and `.node-version` agree |
| `jq` on `.claude/settings.json`, `node --check` on every new script | Pass |
| `guard-readonly-bash` with sample payloads | A read passes, `rm` is blocked for a read-only spoke, and a call with no `agent_type` passes |
| `guard-shared-checkout` after dropping `if` | A non-git command and a worktree commit pass; a main-checkout commit is blocked directly and inside `$(...)` |
| `statusline.mjs` | Renders from a sample payload |

## Needs a human read

| File | Why |
| --- | --- |
| `.claude/skills/finishing-work/SKILL.md` | Mechanically retargeted: only the `creating-prs` references were swapped. Its step on dispatch journals refers to a writer-spoke loop that is not installed yet |
| `.claude/skills/writing-commits/SKILL.md` | Rules rewritten to this repo's CI; the examples were swapped and may still read oddly |
| `.claude/agents/code-reviewer.md` | Tailored; its SOLID section still has TypeScript examples that apply once TypeScript lands |
| `.claude/hooks/guard-readonly-bash.mjs` | Installed verbatim. Its block message points at `CLAUDE.md § Agent Operating Model`, a section this project's `.claude/CLAUDE.md` does not have |

**Not exercised:** `write-compact-handoff.mjs` and `reinject-compact-handoff.mjs` (they need a live PreCompact or SessionStart payload), a literal `bash -c '...'` wrapper under `guard-shared-checkout`, and the domain-map check for uncovered config files (the repo has no toolchain config files to classify).

## Assumed, not answered

None. Every interview question was answered.

## Plugins

Enabled in `.claude/settings.json`. Enabling does not install them: each person runs the command once per clone.

| Plugin | Install command | Prerequisite |
| --- | --- | --- |
| context7 | `claude plugin install context7@claude-plugins-official --scope project` | None |
| typescript-lsp | `claude plugin install typescript-lsp@claude-plugins-official --scope project` | `typescript-language-server` on `PATH` |
| claude-md-management | `claude plugin install claude-md-management@claude-plugins-official --scope project` | None |
| github | `claude plugin install github@claude-plugins-official --scope project` | None |
| security-guidance | `claude plugin install security-guidance@claude-plugins-official --scope project` | Python 3.8 or newer; adds a per-turn review that spends tokens |
| claude-security | `claude plugin install claude-security@claude-plugins-official --scope project` | Python 3.9 or newer |

**Declined:** skill-creator, claude-code-setup, agent-sdk-dev, mcp-server-dev. **Integrations:** none offered, because there is no root `package.json` to match an SDK against.

**Status line theme:** the owner answered yes, so `env.GROUNDWORK_STATUSLINE_THEME` is `m3l-design`.

## Follow-ups

- **Dependabot:** this run never writes the `npm` block in adopt mode. The existing `.github/dependabot.yml` already has an `npm` entry for `/tools/deploy` only. When a root pnpm lockfile lands, paste in the grouped `npm` entry for `/`. Dependabot support for the project's pnpm version is **unconfirmed**: check the first Dependabot pull request, and expect failed or partial updates if the project uses `catalogs` or workspace `overrides`.
- **Notifications:** Claude Code sends a desktop notification by itself only in Ghostty, Kitty and iTerm2. In another terminal, set `"preferredNotifChannel": "terminal_bell"` in `~/.claude/settings.json`.
- **Fewer permission prompts:** after a few sessions, run `/fewer-permission-prompts`. The baseline ships no allowlist because it cannot know the project's commands.
- **`Read(./.env.*)` deny:** by the gitignore-style matching the permissions docs describe, it likely also blocks reading `.env.example` (not tested). That is the baseline's rule; change it if the team wants Claude to read the example file.
