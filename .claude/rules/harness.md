---
paths:
  - ".claude/**"
---

# Harness files (`.claude/**`)

> Loads when you read or edit anything under `.claude/`. `node bin/check-harness.mjs`
> grades this folder. A rule file whose `paths` glob matches no file only gets a warning, so read
> the warnings too: that rule never loads. Its CLAUDE.md
> checks (a rule file CLAUDE.md never names, a `.claude/` path that does not exist) read
> `CLAUDE.md` at the repository root, which this repository does not have, so today they
> check nothing. Name every rule file in `.claude/CLAUDE.md` by hand until the grader also
> reads `.claude/CLAUDE.md`.

Most of `.claude/` is the m3l-groundwork baseline (`.groundwork/groundwork.lock.json` lists
which files). Update those with groundwork, not by hand, or the next update overwrites the
edit.

| Path | What it does |
| --- | --- |
| `.claude/settings.json` | Denies reading `.env*`, `secrets/**` and credential files and editing lockfiles or `.git/`, registers the hooks below (every PreToolUse guard blocks on failure), sets the status line and enables the project plugins |
| `.claude/hooks/require-signoff.sh` | Blocks a `git commit` without `-s`/`--signoff`. Registered first on the Bash matcher |
| `.claude/hooks/guard-git-push-signed.mjs` | Blocks a `git push` with an unsigned or badly signed commit, where commit signing is on |
| `.claude/hooks/guard-double-background.mjs` | Blocks a command that sets `run_in_background` and also detaches itself (`nohup`, `disown`, a trailing `&`) |
| `.claude/hooks/guard-shell-portability.mjs` | Blocks a Bash command certain to fail under zsh or macOS BSD tools |
| `.claude/hooks/guard-secret-writes.mjs` | Blocks writing a secret to disk, from Write, Edit, NotebookEdit and Bash. See the gotcha in `.claude/CLAUDE.md` |
| `.claude/hooks/guard-shared-checkout.mjs` | Blocks edits, commits and branch creation in a main checkout: work in a worktree |
| `.claude/hooks/guard-readonly-bash.mjs` | Holds the read-only agents in `.claude/agents/` to read-only shell commands |
| `.claude/hooks/write-compact-handoff.mjs`, `reinject-compact-handoff.mjs` | Carry a work summary across a compaction or resume through `tmp/` |
| `.claude/hooks/statusline.mjs`, `statusline-layout.mjs` | The five-row status line; `GROUNDWORK_STATUSLINE_THEME` in `.claude/settings.json` picks the m3l-design palette |
| `.claude/agents/` | `Explore`, `code-reviewer` and `silent-failure-hunter`, all read-only |
| `.claude/skills/` | The baseline workflows (commits, CI, scan alerts, Dependabot PRs, PR checks, tracker items, finishing work, harness guidance), `customize` for groundwork packs, and the `subagent-rows` mod |
| `.claude/rules/` | The rules, each named in `.claude/CLAUDE.md`. All are path-scoped except `sandbox-tests.md` |
