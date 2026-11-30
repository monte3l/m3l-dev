# Adoption report

Generated 2026-11-30T19:19:56.683Z by m3l-groundwork 1.6.2 (inventory schema 6).

**Mode:** adopt -- --adopt forced

## Codebase shape

m3l-dev is a blank scaffold started from the org blueprint (one commit, 125 tracked files). It is meant to become a toolchain and editor baseline for monte3l projects plus a VS Code extension whose `m3l: Doctor` command checks a machine and only reports. The roadmap ships mise first, then editor files, then Doctor and a CLI that share checks, then an optional dev container.

- Product code: none. The only runnable code is the vendored docs kit under `design/source/docs-kit/` (plain Node ESM) and `bin/lib/signed-range.mjs`.
- Package manager: none at the root. The one manifest and lockfile is `tools/deploy/` (npm, pins `wrangler`).
- TypeScript, tests, linter, formatter: none. `tools/ci/vitest-summary.mjs` is a Vitest reporter that nothing uses yet.
- Node pin: 24 (`.node-version`).
- Project kind: **CLI** (answered by the owner; the repo has no `exports` map, `bin`, framework dependency or plugin manifest to infer it from).

## Toolchain enforcement in effect

- **Gate:** `verify.yml` has a placeholder `checks` job that exits 1 on purpose, so `verify` is always red until the repository's checks are wired into it. No git hooks, no lefthook or husky.
- **CI (15 workflows, every action pinned to a commit SHA):** commit-lint, dco, dependency-review, docs, docs-freshness, docs-live, environments, gitleaks, labeler, release (shared workflows from `monte3l/.github`), reuse, scancode, scorecard, verify, workflow-lint (actionlint and zizmor).
- **Commands that exist:** `node design/source/docs-kit/build.mjs --check`, which CI does not run on pull requests yet.
- **Mismatch found:** `SECURITY.md` says CodeQL runs in CI, but no workflow runs it. It may be enabled as GitHub's default setup; the files cannot confirm that.

## Toolchain grade

No TypeScript toolchain files (tsconfig, ESLint or vitest config, verify steps) found -- nothing to grade.

## Existing Claude Code harness

The state after Round 1 and Round 2 (the survey saw none of the agents and skills, and missed `.claude/CLAUDE.md` and `require-signoff.sh`).

- **Agents (3):** `Explore`, `silent-failure-hunter`, `code-reviewer`. `test-author` and `code-implementer` are kept by decision and deferred until a `package.json` exists.
- **Skills (9):** `finishing-work`, `harness-guidance`, `writing-commits`, `triaging-ci`, `watching-pr-checks`, `reviewing-dependabot-prs`, `triaging-scan-alerts`, `subagent-rows` and `customize`.
- **Hooks (9 registered scripts on 3 events):** PreToolUse on Bash: `require-signoff.sh`, `guard-git-push-signed`, `guard-double-background`, `guard-shell-portability`, `guard-secret-writes`, `guard-shared-checkout`, `guard-readonly-bash`. PreToolUse on Write, Edit and NotebookEdit: `guard-secret-writes`, `guard-shared-checkout`. PreCompact: `write-compact-handoff`. SessionStart: `reinject-compact-handoff`. All PreToolUse hooks set `onFailure: "block"`. A `statusLine` runs `statusline.mjs`.
- **Rules:** none (the baseline's rules assume `src/` and `tests/`).
- **Settings:** `permissions.deny` (secrets reads, lockfile and `.git` edits), `env.GROUNDWORK_STATUSLINE_THEME`, six `enabledPlugins`, `worktree.baseRef: "fresh"`. No `settings.local.json`.
- **Memory file:** `.claude/CLAUDE.md` (not a root `CLAUDE.md`), with a Commands table, Conventions and Gotchas.
- **Known behaviour:** `guard-secret-writes` blocks a Bash command it cannot tokenise if the command names a writer such as `cp`, `sed` or `tee`; it blocked several read-only commands during this run.

## Harness grade

- **Wiring (structural):** 17 of 17 checks pass.
- **Quality (rubric):** 100% over 8 checks -- advisory, never a blocker.
- **Drift from the baseline harness:** 1 identical, 3 divergent, 28 absent. Informational only -- `/customize` rewrites the baseline on purpose, so divergence is not a defect.

### Wiring findings

None.

### Quality findings (advisory)

None.

### Baseline harness files this project has changed

- .claude/hooks/guard-git-push-signed.mjs
- .claude/hooks/guard-secret-writes.mjs
- .claude/settings.json

## Human-facing docs & guidelines

- `README.md`: states the purpose, the three-part plan (mise pins, editor starters, `m3l: Doctor`), Node 24, and one working command (`node design/source/docs-kit/build.mjs --check`). It says plainly that `verify` fails on purpose.
- `ROADMAP.md`: mise baseline, then editor files and fonts, then the Doctor extension and CLI, then an optional dev container. It is conditional on mise holding up on a second machine.
- `SECURITY.md`: reports go through GitHub private vulnerability reporting. It says no test yet enforces that Doctor only reports, and it names CodeQL, which has no workflow.
- `docs/design.md`: Context, Goals, Non-goals, Users, Approach and four open questions. It never names a language, packaging tool or test approach.
- `docs/decisions/`: the MADR template and an index only. There are no decision records.
- `knowledge/`: an empty LLM-maintained wiki with its own rules in `knowledge/CLAUDE.md`.
- `design/`: a vendored copy of m3l-design v1.6.0 that must not be edited by hand.
- **Conventions in force:** Conventional Commits with `Signed-off-by` and signed commits; MIT with REUSE; Markdown in the m3l-design style (bold, never italics; every tracked `.md` is a docs page or is excluded in `docs.config.mjs`).

## Baseline caps after a merge

Real counts after Round 1. The caps belong to the baseline harness; the project's own workflows and the two staged-only writers are not counted against it.

| Artifact | Baseline | Installed now | Deferred | Cap |
| --- | --- | --- | --- | --- |
| Agents | 5 | 3 | 2 (`test-author`, `code-implementer`) | 5 |
| Skills | 8 | 9 (7 from the baseline and packs, `subagent-rows`, `customize`) | 3 (`starting-work`, `creating-prs`, `typescript-guidance`) | 8 |
| Hooks | 10 | 9 registered scripts | 7 TypeScript and src guards | 10 |
| Workflows | 3 | 15 (all the project's own) | 2 (`ci.yml`, `security-audit.yml`) | 3 |
| Scripts | 12 | 2 (`check-harness`, `check-node-version`), plus 4 shared libs | 9 files under `bin/` | 12 |

Skills are one over the baseline cap of 8 because `customize` is the bootstrap skill and `subagent-rows` is a plugin-shaped mod; neither is a baseline skill.

## Available packs

### claude-github

- Modes: fresh, adopt
- Budget: 0 agent(s), 0 skill(s), 0 hook(s), 2 workflow(s), 0 script(s)
- Adopt notes: claude.yml only reacts to @claude mentions from a repository owner, member or collaborator (author_association), so an outside commenter on a public repository cannot start a job that holds contents: write and your auth secret. It also commits through the GitHub API (use_commit_signing) so a signed-commits ruleset accepts its work. Since claude-code-action v1.0.268 a mention on a pull request is skipped if the branch was pushed to after the mention, and the tracking comment asks for a new one. claude-pr-review.yml runs on every non-bot, non-fork pull request, so it spends API credits on each push -- delete it and keep claude.yml if you only want on-demand help. Both workflows need one thing this pack cannot verify or install: an ANTHROPIC_API_KEY repository secret (the active default), or a CLAUDE_CODE_OAUTH_TOKEN from a Claude subscription, or a Workload Identity Federation setup in the Anthropic Console -- see the comments in .github/workflows/claude.yml for all three. An adopted project that already has its own .github/workflows/claude.yml or claude-pr-review.yml surfaces as an ordinary file conflict -- keep the existing one if it's already configured for that project's own auth choice, since this pack's version would just overwrite a working setup with its own generic defaults. The two workflows ship without an SPDX header on purpose (a header would carry a project-name token that stays literal in an adopt-mode install); a project that also installs `licensing` gets the headers from that pack's `check-license-headers.mjs --fix` backfill. These workflows used to ship inside the `github` pack; a project that installed that pack before the split keeps its files untouched.

### frontend

- Modes: fresh, adopt
- Budget: 1 agent(s), 1 skill(s), 0 hook(s), 0 workflow(s), 0 script(s)
- Adopt notes: Both files install anywhere a .claude/ directory exists and need no gate runner. ui-reviewer is a read-only review spoke (model claude-sonnet-5-5 at medium effort, tools Read, Grep and Glob only, so it never runs a command): nothing in the baseline's hub-and-spoke instructions dispatches it by name, so ask for it after changing UI, or add it to the project's own CLAUDE.md review step. It reviews source statically and cannot measure contrast, focus order or layout, so it reports those as NOT CHECKED instead of guessing. new-component ships no framework templates: it reads an existing sibling component to learn the project's layout, naming and test conventions, so it works best with at least one component already in the project (with none it stops and asks the owner which conventions to use), and it hands the writing to test-author and code-implementer, which an adopted project must keep for the skill to work as written.

### github

- Modes: fresh, adopt
- Budget: 0 agent(s), 3 skill(s), 0 hook(s), 0 workflow(s), 0 script(s)
- Adopt notes: The three skills need only `gh` CLI auth (already required by every other gh-CLI-based skill this baseline ships) and install anywhere a .claude/ directory exists. triaging-scan-alerts reads code-scanning alerts, and nothing in the baseline or this pack produces them: turn on GitHub's CodeQL default setup for the repository (Settings > Code security), or install the `supply-chain` pack, whose scorecard.yml uploads SARIF, otherwise the skill's first call returns "code scanning is not enabled" and reports nothing. watching-pr-checks' handoff to /triaging-ci degrades gracefully if the project doesn't have that skill installed -- it still reports the real failure, just without the handoff. The Claude Code GitHub Action workflows (claude.yml, claude-pr-review.yml) used to ship in this pack and are now the separate `claude-github` pack; a project that installed this pack before the split keeps those files untouched.

### harness-extras

- Modes: fresh, adopt
- Budget: 0 agent(s), 0 skill(s), 4 hook(s), 0 workflow(s), 0 script(s)
- .claude/settings.json has no "PreCompact" entry yet
- .claude/settings.json has no "SessionStart" entry yet
- .claude/settings.json already has a "PreToolUse" entry (2 registration(s))
- Adopt notes: The compaction hooks install anywhere a .claude/ directory exists, but guard-readonly-bash.mjs imports ../../bin/lib/agent-roster.mjs (the baseline's list of writer spokes) -- copy that file alongside it in an adopted project, or skip that one hook. The PreCompact hook writes tmp/compact-handoff-<session_id>.json under the git worktree the session runs in (from the hook payload's cwd, since CLAUDE_PROJECT_DIR does not follow a session into a linked worktree) -- fresh mode's baseline .gitignore already lists tmp/ unconditionally, but an adopted project's own .gitignore was never touched by adopt mode, so add tmp/ there too before this pack's hooks run, or the handoff artifact can end up committed. The size-ratchet gate and the type-design-analyzer agent that used to ship here are now the separate `quality` pack. The status line that used to ship here is now the separate `statusline` pack, so installing this one never touches a project's own `statusLine` setting. guard-readonly-bash.mjs judges a read-only spoke's Bash command against an ALLOWLIST of read verbs (the baseline's own toolchain: pnpm, npm, eslint, prettier, tsc, vitest, knip, publint, attw, plus git subcommands for reading and the usual shell readers), so in an adopted project on yarn, make, jest or biome a read-only spoke is blocked from running those directly: have it call a package.json script (pnpm <script> and npm run <script> still pass) or add the verb to READ_ONLY_VERBS in the copied hook. A script file run through node or a package script is not inspected, so the guard raises the bar and proves nothing. guard-shell-portability.mjs is the org's verbatim starter (monte3l/.github, blueprint/files/) and needs nothing else. It reads SHELL and the platform, so it only fires under zsh or on macOS, and it carries onFailure block like the baseline's guards: an unreadable payload blocks every Bash call until the entry is removed. In an adopted project, add .claude/hooks/guard-shell-portability.mjs to .prettierignore: it is a verbatim copy, and reformatting it would make it a custom copy that no sync refreshes.

### licensing

- Modes: fresh
- Budget: 0 agent(s), 0 skill(s), 0 hook(s), 0 workflow(s), 0 script(s)
- no bin/lib/verify-steps.packs.json found -- no bin/verify.mjs-shaped gate runner detected
- Adopt notes: REQUIRED right after install, before the first pnpm verify: `git add -A`, then `node bin/check-license-headers.mjs --fix`, then `git add -A` again and commit the result (the gate only checks git-tracked files, so a fresh project with nothing staged passes it vacuously and fails on every file at its first push) -- templates/core has never had a license-header gate before this pack, so every one of its own files (hooks, bin/ scripts, CI workflows, the placeholder src/tests, and the workflows of any other installed pack such as `claude-github` or `supply-chain`) is missing the SPDX header this pack's gate now requires. The shipped REUSE.toml and gate header use NOASSERTION as the license identifier because the pack cannot know the project's license: edit REUSE.toml and the headerLines() function in bin/check-license-headers.mjs once it is decided (a LICENSE file, if one exists, is the source of truth). In a hand-copied install the CLI does not substitute tokens, so replace every literal `__PROJECT_NAME__` in the copied files (REUSE.toml, the SPDX headers) with the project's real name first. Fresh mode only: the backfill fails an established project's pnpm verify until it has touched every file, so it is staged like every other pack (at .groundwork/packs/licensing/) but never auto-installed in adopt mode -- if an adopted project wants it, copy .groundwork/packs/licensing/files/ by hand, dropping the `.staged` suffix from every name (or copy templates/packs/licensing/files/ from this repo directly) and run the backfill above. The license-headers verify step is a lint-group gate and installs anywhere a bin/verify.mjs-shaped gate runner exists; wire it into the project's real one if it differs. REUSE.toml also carries globs for `.gitleaks.toml` and `.worktreeinclude`, the files the `supply-chain` and `worktrees` packs add, so the gate's uncovered-file check passes whether or not those packs are installed. This gate used to ship in the `publishing` pack; a project that installed that pack before the split keeps its files untouched.

| File | Differing keys |
| --- | --- |
| REUSE.toml | (whole file) |

### publishing

- Modes: fresh
- Budget: 0 agent(s), 0 skill(s), 0 hook(s), 1 workflow(s), 2 script(s)
- no bin/lib/verify-steps.packs.json found -- no bin/verify.mjs-shaped gate runner detected
- Adopt notes: REQUIRED right after install, before the first pnpm verify -- one step, or pnpm verify fails immediately, not from a real regression but from a setup gap this pack cannot close itself: `pnpm add -D @changesets/cli` -- the wiring contract only extends package.json's scripts, never its dependencies (see templates/packs/README.md), so the wired `changeset`/`version:packages` scripts reference a binary knip's own unlisted-binaries check correctly flags as missing until this is installed. In a hand-copied install the CLI does not substitute tokens, so replace every literal `__PROJECT_NAME__` in the copied files (the SPDX headers in bin/, the workflows) with the project's real name first. Fresh mode only: a release pipeline encodes decisions (whether the package is actually public, which registry, whether a GitHub App backs the version PR) this pack cannot survey or guess at safely, so it is staged like every other pack (at .groundwork/packs/publishing/) but never auto-installed in adopt mode -- if an adopted project wants it, copy .groundwork/packs/publishing/files/ by hand, dropping the `.staged` suffix from every name (or copy templates/packs/publishing/files/ from this repo directly) and work through the one-time setup below. check-publish-version.mjs is deliberately NOT one of this pack's wired verify steps: with changesets, package.json's version on the release branch is always the one just published between releases, so a version-already-published check running on every ordinary push (via pnpm verify / pre-push) would fail every single time until the next version PR lands -- it is instead invoked directly as a step inside release.yml's pack job, the one place "is this version about to collide with an already-published one" is actually the right question to ask. The remaining verify-group gate (dts-deps) installs anywhere a bin/verify.mjs-shaped gate runner exists; wire it into the project's real one if it differs. Both check-publish-version.mjs and check-dts-deps.mjs no-op (checked: 0, not a failure) on a package.json with `private: true` (the baseline's own default) or (check-dts-deps.mjs only) with no dist/**/*.d.ts yet -- flip `private` to `false` (and set a real `name`) once the package is actually meant to publish. The pack assumes a public package: `.changeset/config.json` ships `access: public`, npm refuses `restricted` for an unscoped name, and the publisher always requests provenance, which npm ties to a public source repository -- a private scoped package needs `access: restricted` and the `provenance: true` option removed from the libnpmpublish call in bin/npm-stage-publish.mjs. `@changesets/changelog-github` (and its `repo` option) is a drop-in swap for `.changeset/config.json`'s plain default changelog generator, once this project's GitHub repository is known, for changelog entries that link back to the originating PR/commit -- see `.changeset/README.md`. One-time setup before release.yml's first real run (distinct from the pnpm-verify prerequisite above), distilled from this repo's own .claude/rules/releases.md: (1) npm cannot configure a trusted publisher for a package that doesn't exist yet -- publish once by hand with a temporary token first; (2) the trusted publisher is bound to the exact workflow filename `release.yml` -- renaming or moving it breaks publishing until reconfigured on npmjs.com; (3) set the trusted publisher's allowed actions to staged-only (staged publishing only, npm's own default and recommendation since 2026-09-03) -- a maintainer runs `npm stage approve <id>` (2FA, never automatable) before a version actually installs; (4) create an `npm-publish` GitHub environment (via `gh api`, not committed as JSON) with a required reviewer, restricted to the release branch, so the `publish` job itself pauses before the git tag/Release/stage-publish exist; (5) if branch protection requires status checks on every PR with no bypass actor, the version-PR job needs a GitHub App installation token (`APP_CLIENT_ID`/`APP_PRIVATE_KEY` repo secrets), not the default GITHUB_TOKEN, or those checks never trigger and the PR can never merge -- if this project has no such rule, `github-token: ${{ secrets.GITHUB_TOKEN }}` is enough and the app-token step can be dropped. release.yml pins `tools/release/` (the exact libnpmpublish and npm-registry-fetch versions the publish job installs; it stages through them, not the npm CLI, because the CLI's bundled dependencies cannot be patched by an override) but the baseline's dependabot.yml only covers the github-actions ecosystem, so that pin goes stale unless you add an `npm` entry with `directory: "/tools/release"` to the project's own .github/dependabot.yml. The staged id to approve is printed by the workflow's "Show the staged ids to approve" step (and annotated on the run), and the `npm stage approve <id>` command is also written to the job summary. The secret-scanning and Scorecard workflows that used to ship here are now the separate `supply-chain` pack. The SPDX/REUSE license-header gate that used to ship here is now the separate fresh-only `licensing` pack: this pack's own scripts and release.yml still carry SPDX headers with a NOASSERTION license identifier, which is harmless without that gate but is what it would check.

| File | Differing keys |
| --- | --- |
| .github/workflows/release.yml | (whole file) |

### quality

- Modes: fresh, adopt
- Budget: 1 agent(s), 0 skill(s), 0 hook(s), 0 workflow(s), 0 script(s)
- no bin/lib/verify-steps.packs.json found -- no bin/verify.mjs-shaped gate runner detected
- Adopt notes: check-file-budget.mjs's ROOTS default assumes a flat src/+tests/ layout and its ceilings are this baseline's defaults -- in an adopted project, re-point ROOTS at the project's real source layout (or drop the gate) before wiring it. check-file-budget.mjs imports ./lib/report.mjs, a baseline file that an adopted project will not have -- copy bin/lib/report.mjs alongside the gate, or treat the gate as not installable. The verify step assumes a bin/verify.mjs-shaped gate runner; if the project has none, install the agent and report the gate as not installable rather than inventing one. The type-design-analyzer agent has no such dependency and installs anywhere a .claude/agents/ directory exists; it is a read-only review spoke (model claude-opus-5-5 at xhigh effort, more expensive than the baseline's reviewers, which run claude-opus-5-5 at medium effort), and nothing in the baseline's hub-and-spoke instructions dispatches it by name -- ask for it after changing exported types, or add it to the project's own CLAUDE.md review step.

### service

- Modes: fresh, adopt
- Budget: 1 agent(s), 1 skill(s), 0 hook(s), 0 workflow(s), 0 script(s)
- Adopt notes: Both files install anywhere a .claude/ directory exists and need no gate runner. performance-analyzer is a read-only review spoke (model claude-sonnet-5-5 at medium effort, tools Read, Grep and Glob only, so it never runs a command): nothing in the baseline's hub-and-spoke instructions dispatches it by name, so ask for it after changing server code, or add it to the project's own CLAUDE.md review step. It reviews source statically and cannot profile or load-test, so it reports those as NOT CHECKED instead of guessing. api-doc ships an OpenAPI template (openapi-template.yaml, inside the skill directory) and reads the project's own route or handler code to learn what to document, so it works for any framework; it writes a docs file (docs/api/openapi.yaml by default) and never touches src/ or tests/, and it marks anything it cannot confirm from the code as TODO and unverified.

### statusline

- Modes: fresh, adopt
- Budget: 0 agent(s), 1 skill(s), 2 hook(s), 0 workflow(s), 0 script(s)
- .claude/settings.json has no top-level "statusLine" yet
- Adopt notes: The statusline scripts read only the stdin payload, .git/HEAD (via node:fs, never a git subprocess) and process.availableMemory()/os.totalmem(), so they install anywhere a .claude/ directory exists -- no dependency on the baseline's file layout. The one real adopt risk is the top-level `statusLine` key: a project that already defines it collides, and its existing value must be shown and decided on, never overwritten -- if it is set, skip that key and the two scripts that render it and install only the `subagent-rows` mod. A project that still carries the deprecated `subagentStatusLine` key keeps it untouched (the mod's row text overrides it); tell the owner the key is deprecated and can be removed, and never remove it without asking. A statusLine in .claude/settings.local.json (or one passed with --settings) also shadows the project one; the user's own ~/.claude/settings.json ranks lower and does not -- check those before concluding the pack is wired. rate_limits.spend_limit and prompt_cache need Claude Code v2.1.251+, and the `subagent-rows` mod needs Claude Code v2.1.326+ (the `AgentRow` render site) and a trusted project folder -- it loads as `subagent-rows@skills-dir`, is skipped under `-p` in an untrusted folder, and setting `subagent-rows@skills-dir` to `false` under `enabledPlugins` in `.claude/settings.local.json` turns it off; before v2.1.326 it never fires and rows keep Claude Code's default look. Each statusLine segment renders only when present, so an older Claude Code degrades to fewer segments rather than breaking. The scripts behave the same on macOS and Linux; the memory segment uses process.availableMemory() (Node 22+), and on macOS with an older Node it is hidden rather than shown from os.freemem(), which undercounts there. Below roughly 40 columns the layout drops segments by priority rather than wrapping. Colors are the terminal's ANSI-16 by default; `GROUNDWORK_STATUSLINE_THEME=m3l-design` in the `env` block of .claude/settings.json switches the status line to the m3l-design truecolor palette (light or dark from COLORFGBG), and NO_COLOR turns color off under either. The pack never sets that key: add it only when the owner explicitly asks, add-only, and if `env.GROUNDWORK_STATUSLINE_THEME` already holds another value show it and ask. The `subagent-rows` mod reads the same key through `$.settings.read({ key: "env" })` (it cannot see the shell's environment), so its first row after a start uses the default colors and later rows use the theme (a `/theme` change shows after the next start); it takes light or dark from Claude Code's `theme` setting (read the same way; `auto` and custom themes say nothing), then from COLORFGBG in that env block, then assumes dark. These scripts used to ship inside the `harness-extras` pack; a project that installed that pack before the split keeps its files untouched.

### supply-chain

- Modes: fresh, adopt
- Budget: 0 agent(s), 0 skill(s), 0 hook(s), 2 workflow(s), 0 script(s)
- Adopt notes: An adopted project that already has its own .github/workflows/gitleaks.yml or scorecard.yml surfaces as an ordinary file conflict -- keep the existing one if it already works, since this pack's version would just replace a configured setup with its generic defaults. gitleaks.yml needs a free GITLEAKS_LICENSE repo secret for an organization-owned repository (gitleaks-action's own requirement); scorecard.yml assumes a public repository (`publish_results: true` needs one) -- set it `false` for a private repo. gitleaks.yml is read-only and scorecard.yml holds security-events: write and id-token: write in its analysis job; neither is a required check by default, so add either to branch protection once it has a clean run. The SPDX/REUSE license-header gate is not part of this pack: it lives in the fresh-only `licensing` pack, because it fails an established project's `pnpm verify` until a one-time backfill touches every file. The two workflows ship without an SPDX header on purpose (a header would carry a project-name token that stays literal in an adopt-mode install); a project that also installs `licensing` gets the headers from that pack's `check-license-headers.mjs --fix` backfill.

| File | Differing keys |
| --- | --- |
| .github/workflows/gitleaks.yml | (whole file) |
| .github/workflows/scorecard.yml | (whole file) |

### worktrees

- Modes: fresh, adopt
- Budget: 0 agent(s), 1 skill(s), 3 hook(s), 0 workflow(s), 0 script(s)
- .claude/settings.json has no "SessionStart" entry yet
- .claude/settings.json already has a "PreToolUse" entry (2 registration(s))
- .claude/settings.json has no "PostToolUse" entry yet
- Adopt notes: ensure-worktree-deps.mjs runs `pnpm install --frozen-lockfile --prefer-offline` automatically the first time a session starts inside a freshly created worktree with no node_modules yet -- this runs every dependency's lifecycle scripts the same way any `pnpm install` does, limited only by whatever `allowBuilds`/`onlyBuiltDependencies` policy the project's own pnpm config already sets (see typescript-guidance's pnpm supply-chain coverage if none is set). If node_modules in the worktree is a symlink (the usual result of `worktree.symlinkDirectories: ["node_modules"]` in .claude/settings.json, which this hook never reads), the hook detects the symlink and skips -- installing there would mutate the main checkout's own node_modules through the symlink. guard-worktree-only.mjs is registered with `"onFailure": "block"` (Claude Code 2.1.295 or later; an older version ignores the key), so a hook that cannot start, times out, exits with a code other than 0 or 2 or prints invalid JSON blocks the write instead of letting it through. A project that installed this pack before it carried that key has the same registration without it: /customize adds the missing key when it installs the pack again, and otherwise add `"onFailure": "block"` to that registration in .claude/settings.json by hand. It blocks every src/tests write outside a linked worktree under .claude/worktrees/, on any branch, for any caller (hub or writer spoke) -- this is stricter than guard-branch-isolation.mjs (which only blocks on main) and guard-hub-src-writes.mjs (which blocks the hub and any non-writer subagent); confirm the team actually wants every change routed through a worktree before installing this pack, since it changes the day-to-day workflow, not just adds a nicety. `.claude/worktrees/` should already be gitignored (the baseline's own .gitignore covers this); if adopting into a project with a hand-rolled .gitignore that doesn't, add it before installing. repair-core-bare.mjs resets `core.bare = true` to `false` in a non-bare repo's shared .git/config at session start and after EnterWorktree/ExitWorktree/Agent calls: Claude Code's worktree tools have been reported to leave it set (anthropics/claude-code#58345, #69802: user bug reports, both since closed as not planned, so whether it still reproduces is unconfirmed), which breaks `git status` in the main checkout. It only acts on a provably non-bare repository (its common git dir is named .git and contains an index), never on a genuine bare repo -- including a bare clone stored in a directory called .git -- and reports a failed repair on stdout rather than silently.

## What groundwork changed

- **Added from the baseline (16 files):** `.gitignore`, three agents (`Explore`, `silent-failure-hunter`, `code-reviewer`), four skills (`finishing-work`, `harness-guidance` with its source list, `writing-commits`, `triaging-ci`), six `bin/` files (`check-harness`, `check-node-version` and four libs) and `docs/research/harness-refresh.md`. The other 47 of the 63 staged files were dropped, with reasons in `.groundwork/customization-report.md`. Two more files (`guard-shell-portability.mjs` and `.gitleaks.toml`) already matched the baseline and needed nothing.
- **Conflicts (8):** all kept as the project has them. Only `.claude/settings.json` was merged, add-only: the baseline's `permissions.deny`, the pack hook registrations, `statusLine`, `env.GROUNDWORK_STATUSLINE_THEME` and six `enabledPlugins`.
- **Packs installed (3):** `github`, `harness-extras`, `statusline`. Recorded in `.groundwork/installed-packs.json`.
- **Round 2 (harness-guidance, first sweep 2026-11-30):** fixed the `.claude/CLAUDE.md` import to `@../docs/design.md`; added `onFailure: "block"` to `guard-readonly-bash`; dropped the `if` filter on `guard-shared-checkout`; ignored `.claude/settings.local.json`. Tracker: `docs/research/harness-refresh.md`.
- **Side edits:** `docs.config.mjs` excludes `docs/research/**` and `.groundwork/**`; `.claude/CLAUDE.md` lists the commands that exist.

## Could not be determined

- Whether CodeQL runs on this repository: `SECURITY.md` says so, no workflow does, and GitHub's default setup cannot be seen from the files.
- Whether the changelog entries for 2.1.326 to 2.1.330 are accurate: the fetch was truncated, and the one entry checked (2.1.329) was mis-summarised.
- How a literal `bash -c '...'` wrapper interacts with `guard-shared-checkout`: not exercised.

## Next step

`/customize` has run. Read `.groundwork/customization-report.md` for the five answers, what was installed and dropped, what needs a human read, and the follow-ups that are per user (plugin installs, notifications).

The `.gitignore` now tracks the two reports, the installed-packs ledger, the lock, `answers.json` and `base/`, and ignores the rest of `.groundwork/` (the inventory holds absolute machine paths and the staged copies are bulky). A clone therefore holds the reports but no `.groundwork/inventory.json`: re-run `npx @monte3l/groundwork .` and then `/customize`.
