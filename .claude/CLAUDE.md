# CLAUDE.md

<!-- The sections follow blueprint/claude-md-reference.md in monte3l/.github, which says when each
one earns its lines. Claude Code strips these comments, so they cost no context. -->

m3l-dev is a toolchain and editor baseline for monte3l projects, plus a VS Code extension whose
`m3l: Doctor` command checks a machine against it and only reports. Its one write is a separate
command that applies the starter settings a person picks (decision 0004).

Read @../docs/design.md before changing behaviour. Decision records are in the owners' private
Confluence space, under page 5013548. A cloud session reads them through the Atlassian connector; a
local one cannot, so the rules in `.claude/rules/` restate what each decision means for the code.

## Environment setup

mise pins the tools: `mise.toml` holds exact versions and `mise.lock` their checksums, and nothing
else pins a Node or pnpm version. After `mise trust`, install them with:

```bash
mise install --locked   # exactly the tools mise.lock records; fails if the lock lacks one
```

There is no root `package.json` and nothing else to install. Biome and fast-check have their own
lockfiles in `tools/lint/` and `tools/fuzz/`, and the commands below install them.

## Commands

Each command is a lane, or part of one, in `.github/workflows/verify.yml`. The `verify` check passes
only when every lane does.

| Command | What it checks | Run it after a change to |
| --- | --- | --- |
| `node bin/check.mjs` | Runs `bin/doc-parity.mjs`, checks the Markdown's links, anchors, emphasis and alerts, and checks the design copy against `design/SHA256SUMS`. No docs site is built or published | Markdown, `design/`, or the Doctor's `CHECKS` |
| `node bin/check-harness.mjs` | Grades `.claude/` (agents, skills, hooks, settings, rules) | `.claude/` |
| `node bin/check-toolchain-pin.mjs` | Checks that `mise.toml` is the only pin: exact versions, all locked, no second pin file | `mise.toml`, `mise.lock`, a workflow, `.devcontainer/` |
| `node bin/check-editor-files.mjs` | Checks that `editor/vscode/` starters, `.vscode/`, the Doctor's `extension/starter/`, the extension pack and `editor/m3l.code-profile` agree, that both extensions ship the brand icon from `design/`, and that each has a `files` allowlist for vsce (`--write` rebuilds the derived files) | `editor/`, `.vscode/`, `design/`, an extension manifest |
| `npm ci --ignore-scripts --prefix tools/lint && tools/lint/node_modules/.bin/biome lint --error-on-warnings .` | Lints the JavaScript (`biome.json`); a warning fails like an error | Any JavaScript |
| `node --test tests/doctor.test.mjs` | One test file, without the coverage floor | The code it tests, while you work |
| `node --test --experimental-test-coverage --test-coverage-include='bin/**' --test-coverage-include='extension/**' --test-coverage-lines=80 --test-coverage-branches=75 "tests/*.test.mjs"` | Tests the Doctor, the repository checks and the font installer, and fails below 80% of lines or 75% of branches | `bin/`, `extension/`, `tests/` |
| `node bin/m3l-doctor.mjs --skip signing` | Runs the Doctor on this repository, as the `Doctor` lane does. It needs mise | The Doctor, `mise.toml`, `editor/` |
| `npm ci --ignore-scripts --prefix tools/fuzz && node --test tools/fuzz/properties.js` | Fuzzes the Doctor's parsers and checks with fast-check, as the `Doctor fuzz` lane does | `extension/lib/`, `tools/fuzz/` |

`verify` also needs four lanes with no command of their own here: `Toolchain (Linux)` and
`Toolchain (macOS)` check the locked Node and pnpm on each system, and the two Node LTS lanes
rerun the docs, harness and test checks on Node 24 and 22. The macOS lane is skipped in the
merge queue, and `verify` accepts that one skip there; every other lane must succeed.

Add a command here when a check lands, and add it to `.github/workflows/verify.yml` as a lane
of its own, listed in the `needs` of the `verify` job.

## Rules

<!-- The reference leaves this table out unless a rule must be known before a matching file is open.
It stays here because the harness grader's claudemd-refs rule wants every rule file named in
CLAUDE.md. See .claude/rules/harness.md. -->

Every file in `.claude/rules/` except `sandbox-tests.md` is path-scoped: it loads when Claude reads
or edits a matching file.

| Rule | Loads for |
| --- | --- |
| `.claude/rules/doctor.md` | The Doctor: `extension/`, `bin/m3l-doctor.mjs`, its tests and fuzz file |
| `.claude/rules/publishing.md` | Extension manifests, `release.yml`, `tools/publish-vscode/`: names are permanent, store trust |
| `.claude/rules/editor-files.md` | `editor/`, `.vscode/`, the Doctor's starter: which files are derived |
| `.claude/rules/toolchain.md` | `mise.toml`, `mise.lock`, `.devcontainer/`: the one pin, Podman |
| `.claude/rules/tests.md` | `tests/`, `tools/fuzz/`: coverage floor, test-quality checklist and how this repository meets the sandbox rules |
| `.claude/rules/sandbox-tests.md` | Every session: the three sandbox rules for tests. The template sync keeps it current, so change it in `monte3l/.github`, not here |
| `.claude/rules/harness.md` | `.claude/`: what each hook, agent and skill does |

## Conventions

- Markdown follows m3l-design: bold, never italics, GitHub alerts matched to severity,
  plain sentences, tables for tabular data.

## Testing

- Tests use `node:test` and `node:assert/strict`, and need no install and no network.
- New behaviour has a test, and a bug fix has a test for its cause. `.claude/rules/tests.md` has the
  rest.

## Git workflow

- Commit with `git commit -s`, signed, as a Conventional Commit. The `main` ruleset rejects
  anything else.
- Work in a worktree off a freshly fetched `origin/main`, never in the main checkout. A hook
  blocks edits and commits there.

## Definition of done

- The commands in the table that match the change pass, and so does `verify` on the pull request. A
  syntax-only check does not count. If a check cannot run, say which one and why.

## Gotchas

<!-- Add a line here each time Claude gets something wrong twice: what it did, what is true.
Remove it when it is fixed. -->

- `.claude/hooks/guard-secret-writes.mjs` blocks a Bash command it cannot tokenise if the
  command names a writer such as `cp`, `sed` or `tee`. A backslash, an unclosed quote or a
  variable in a `cp` target is enough. Write the command with literal paths and no inline
  scripts, or use the Read, Edit and Write tools instead.
- In the Claude Code sandbox `npm ci` fails with `EROFS`, because npm's cache is read-only there. Add
  `--cache "$TMPDIR/npm-cache"` to the command.
- In the sandbox `node bin/check-harness.mjs`, and the test that runs it, can fail with `EACCES` on
  `.claude/settings.local.json`. That file is the sandbox's placeholder, so the failure says nothing
  about the change. CI has no placeholder: read its `Harness grade` lane instead.
- `enabledPlugins` in `.claude/settings.json` turns plugins on but installs nothing. Each
  contributor runs `claude plugin install <name>@claude-plugins-official --scope project`
  once per clone, and a CI run needs the same step.
- The `m3l-*` plugins from the `monte3l` marketplace stay out of `.claude/settings.json`.
  Each contributor who wants one runs `claude plugin install <name>@monte3l --scope local`,
  which enables it in the gitignored `.claude/settings.local.json` for that clone only.
