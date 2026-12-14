# CLAUDE.md

m3l-dev is a toolchain and editor baseline for monte3l projects, plus a VS Code extension whose `m3l: Doctor` command checks a machine against it and only reports. Its one write is a separate command that applies the starter settings a person picks (decision 0004).

Read @../docs/design.md before changing behaviour. Decision records are in the owners' private Confluence space, under page 5013548. A cloud
session reads them through the Atlassian connector; a local one cannot, so the rules in
`.claude/rules/` restate what each decision means for the code.

## Commands

Biome lints the JavaScript (`biome.json`, pinned in `tools/lint/`). Tests use `node --test`, with a coverage floor. mise pins the tools: `mise.toml` holds exact versions
and `mise.lock` their checksums, and nothing else pins a Node or pnpm version. These commands
are the lanes of `.github/workflows/verify.yml`, and the `verify` check passes only when all of
them do:

| Command | What it checks |
| --- | --- |
| `mise install --locked` | Installs exactly the tools `mise.lock` records, and fails if the lock lacks one |
| `node bin/check.mjs` | Runs `bin/doc-parity.mjs`, checks the Markdown's links, anchors, emphasis and alerts, and checks the design copy against `design/SHA256SUMS`. No docs site is built or published |
| `node bin/check-harness.mjs` | Grades `.claude/` (agents, skills, hooks, settings) and this file |
| `node bin/check-toolchain-pin.mjs` | Checks that `mise.toml` is the only pin: exact versions, all locked, no second pin file |
| `node bin/check-editor-files.mjs` | Checks that `editor/vscode/` starters, `.vscode/`, the Doctor's `extension/starter/`, the extension pack and `editor/m3l.code-profile` agree, that both extensions ship the brand icon from `design/`, and that each has a `files` allowlist for vsce (`--write` rebuilds the derived files) |
| `npm ci --ignore-scripts --prefix tools/lint && tools/lint/node_modules/.bin/biome lint --error-on-warnings .` | Lints the JavaScript; a warning fails like an error |
| `node --test --experimental-test-coverage --test-coverage-include='bin/**' --test-coverage-include='extension/**' --test-coverage-lines=80 --test-coverage-branches=75 "tests/*.test.mjs"` | Tests the Doctor, the repository checks and the font installer, and fails below 80% of lines or 75% of branches |
| `node bin/m3l-doctor.mjs --skip signing` | Runs the Doctor on this repository, as the `Doctor` lane does |
| `npm ci --ignore-scripts --prefix tools/fuzz && node --test tools/fuzz/properties.js` | Fuzzes the Doctor's parsers and checks with fast-check, as the `Doctor fuzz` lane does |

`verify` also needs four lanes with no command of their own here: `Toolchain (Linux)` and
`Toolchain (macOS)` check the locked Node and pnpm on each system, and the two Node LTS lanes
rerun the docs, harness and test checks on Node 24 and 22. The macOS lane is skipped in the
merge queue, and `verify` accepts that one skip there; every other lane must succeed.

Add a command here when a check lands, and add it to `.github/workflows/verify.yml` as a lane
of its own, listed in the `needs` of the `verify` job.

## Rules

Path-scoped rules in `.claude/rules/` load when Claude reads or edits a matching file:

| Rule | Loads for |
| --- | --- |
| `.claude/rules/doctor.md` | The Doctor: `extension/`, `bin/m3l-doctor.mjs`, its tests and fuzz file |
| `.claude/rules/publishing.md` | Extension manifests, `release.yml`, `tools/publish-vscode/`: names are permanent, store trust |
| `.claude/rules/editor-files.md` | `editor/`, `.vscode/`, the Doctor's starter: which files are derived |
| `.claude/rules/toolchain.md` | `mise.toml`, `mise.lock`, `.devcontainer/`: the one pin, Podman |
| `.claude/rules/tests.md` | `tests/`, `tools/fuzz/`: coverage floor, test-quality checklist and how this repository meets the sandbox rules |
| `.claude/rules/sandbox-tests.md` | Every file (no `paths`): the three sandbox rules for tests, synced from `monte3l/.github`, never edited here |
| `.claude/rules/harness.md` | `.claude/`: what each hook, agent and skill does |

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
- The `m3l-*` plugins from the `monte3l` marketplace stay out of `.claude/settings.json`.
  Each contributor who wants one runs `claude plugin install <name>@monte3l --scope local`,
  which enables it in the gitignored `.claude/settings.local.json` for that clone only.
