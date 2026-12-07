# CLAUDE.md

m3l-dev is a toolchain and editor baseline for monte3l projects, plus a VS Code extension whose `m3l: Doctor` command checks a machine against it and only reports.

Read @../docs/design.md before changing behaviour. Decisions are in `docs/decisions/`.

## Commands

There is no test runner or linter yet. mise pins the tools: `mise.toml` holds exact versions
and `mise.lock` their checksums, and nothing else pins a Node or pnpm version. These commands
are the lanes of `.github/workflows/verify.yml`, and the `verify` check passes only when all of
them do:

| Command | What it checks |
| --- | --- |
| `mise install --locked` | Installs exactly the tools `mise.lock` records, and fails if the lock lacks one |
| `node design/source/docs-kit/build.mjs --check` | Builds the docs site and checks its links, coverage and design integrity |
| `node bin/check-harness.mjs` | Grades `.claude/` (agents, skills, hooks, settings) and this file |
| `node bin/check-toolchain-pin.mjs` | Checks that `mise.toml` is the only pin: exact versions, all locked, no second pin file |
| `node bin/check-editor-files.mjs` | Checks that `editor/vscode/` starters, `.vscode/`, the extension pack and `editor/m3l.code-profile` agree (`--write` rebuilds the derived files) |

After changing `mise.toml`, refresh the lock with
`mise lock --platform linux-x64,linux-arm64,macos-x64,macos-arm64` and commit both files.

Add a command here when a check lands, and add it to `.github/workflows/verify.yml` as a lane
of its own, listed in the `needs` of the `verify` job.

## Conventions

- Commit with `git commit -s`, signed, as a Conventional Commit. The `main` ruleset rejects
  anything else.
- Work in a worktree off a freshly fetched `origin/main`, never in the main checkout. A hook
  blocks edits and commits there.
- Markdown follows m3l-design: bold, never italics, GitHub alerts matched to severity,
  plain sentences, tables for tabular data.

## Gotchas

<!-- Add a line here each time Claude gets something wrong twice: what it did, what is true. -->

- `.claude/hooks/guard-secret-writes.mjs` blocks a Bash command it cannot tokenise if the
  command names a writer such as `cp`, `sed` or `tee`. A backslash, an unclosed quote or a
  variable in a `cp` target is enough. Write the command with literal paths and no inline
  scripts, or use the Read, Edit and Write tools instead.
- `enabledPlugins` in `.claude/settings.json` turns plugins on but installs nothing. Each
  contributor runs `claude plugin install <name>@claude-plugins-official --scope project`
  once per clone, and a CI run needs the same step.
