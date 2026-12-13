# m3l-dev

[![verify](https://github.com/monte3l/m3l-dev/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/monte3l/m3l-dev/actions/workflows/verify.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/monte3l/m3l-dev/badge)](https://securityscorecards.dev/viewer/?uri=github.com/monte3l/m3l-dev)
[![REUSE status](https://api.reuse.software/badge/github.com/monte3l/m3l-dev)](https://api.reuse.software/info/github.com/monte3l/m3l-dev)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17339/badge)](https://www.bestpractices.dev/projects/17339)
[![OpenSSF Baseline](https://www.bestpractices.dev/projects/17339/baseline)](https://www.bestpractices.dev/projects/17339)

m3l-dev is a toolchain and editor baseline for monte3l projects, plus a VS Code
extension that checks a machine against it. The baseline pins the tools with
mise and sets up the editor, so members work with the same tools on any
machine. The extension's `m3l: Doctor` command reports where a machine differs.
Docs at [dev.monte3l.com](https://dev.monte3l.com).

> [!NOTE]
> The mise baseline, the editor files and the `m3l: Doctor` checks all work
> today. The [Quickstart](#quickstart) sets up the baseline,
> [Editor setup](editor/README.md) lists the editor files, and
> [the Doctor](extension/README.md) says how to run the checks. M3L Dev Doctor
> (`monte3l.m3l-dev-doctor`) and the M3L Dev extension pack (`monte3l.m3l-dev`)
> are on the Visual Studio Marketplace and Open VSX. The optional dev container
> in `.devcontainer/` installs the same locked tools: run
> **Dev Containers: Reopen in Container**.

## Who is this for

- A member setting up a new machine, who wants the same tools and editor
  setup as everyone else without matching versions by hand.
- A member on an existing machine, who wants to know whether their tools or
  settings have drifted from the org's.
- A project maintainer, who wants CI and the editor to run the same checks and
  agree.

## Quickstart

The only prerequisite is mise. See [Requirements](#requirements).

> [!NOTE]
> These steps passed on Linux x86_64 and on an Intel Mac with MacPorts. Apple
> Silicon and the Homebrew and mise.run installers have not been tried yet.

1. Install mise. On an Apple Silicon Mac use Homebrew, `brew install mise`. On
   an Intel Mac use MacPorts, `sudo port install mise`.
2. In a clone of this repository, run `mise trust`, then `mise install --locked`.
3. Run the checks under [Working on this repo](#working-on-this-repo) with
   `mise exec -- <command>`, or activate mise in your shell
   (`mise help activate`) and run them as written.

To follow what ships next, read the [roadmap](ROADMAP.md).

## How it works

Three parts fit together. **mise** pins the tools: `mise.toml` and a committed
`mise.lock` hold exact versions and checksums, and CI installs them with
`mise install --locked`. **Editor starters** in [`editor/`](editor/README.md), such as
`.vscode/extensions.json` and `settings.json`, with the M3L Dev extension pack, a
shared profile and the Atkinson Hyperlegible Mono font (`mise run fonts`), set
up the editor the same way for everyone. The **`m3l:
Doctor`** command compares a machine as it is against what the lock and the
starters say: the live tools against `mise.lock`, git commit signing, the
recommended extensions, `.editorconfig` and the m3l-design version. It shows
the results in the status bar and the Problems view. It changes nothing on its
own: **m3l: Apply Recommended Settings** writes the starter settings you pick,
to user or folder settings as you choose.

The extension and the CLI, `node bin/m3l-doctor.mjs`, run the same checks from
one module, so CI and the editor agree. The `Doctor` lane of `verify` runs the
CLI on this repository. See [the Doctor](extension/README.md) for each check and
how to install the extension. It is on the Visual Studio Marketplace and Open
VSX as `monte3l.m3l-dev-doctor`, and each release also attaches it as a `.vsix`.

## Requirements

- **mise.** It installs the tools. `min_version` in `mise.toml` says which
  release the project needs.
- **Node.js 26 and pnpm 12.** Pinned to exact versions in `mise.toml` and locked
  in `mise.lock`, and used for the docs site check and the harness check. CI
  also runs both checks on Node 24 and 22, the Maintenance lines.

## Working on this repo

These checks run on every pull request, each as a lane of the `verify` workflow,
and the `verify` check passes only when all of them do. You can run each one locally.

```sh
# Installs exactly the tools mise.lock records (the two Toolchain lanes run this)
mise install --locked

# Builds the docs site and checks its links, coverage and design integrity
node design/source/docs-kit/build.mjs --check

# Grades the Claude Code harness under .claude/
node bin/check-harness.mjs

# Checks that mise.toml is the only pin: exact versions, all locked, no second pin
node bin/check-toolchain-pin.mjs

# Checks that the editor starters, .vscode/, the extension pack and the profile agree
node bin/check-editor-files.mjs

# Lints the JavaScript with the Biome version tools/lint pins
npm ci --ignore-scripts --prefix tools/lint
tools/lint/node_modules/.bin/biome lint --error-on-warnings .

# Tests the Doctor and the repository checks, with a coverage floor, then runs the Doctor here
node --test --experimental-test-coverage --test-coverage-include='bin/**' \
  --test-coverage-include='extension/**' --test-coverage-lines=80 \
  --test-coverage-branches=75 "tests/*.test.mjs"
node bin/m3l-doctor.mjs
```

After you change `mise.toml`, refresh the lock and commit both files:

```sh
mise lock --platform linux-x64,linux-arm64,macos-x64,macos-arm64
```

See [`CONTRIBUTING.md`](https://github.com/monte3l/.github/blob/main/CONTRIBUTING.md) for the pull request workflow.

### Project docs

- [`CONTRIBUTING.md`](https://github.com/monte3l/.github/blob/main/CONTRIBUTING.md) -- how to contribute.
- [`SECURITY.md`](SECURITY.md) -- reporting a vulnerability.
- [`ROADMAP.md`](ROADMAP.md) -- what is next, what is not done and what the project will not do.
- [`docs/design.md`](docs/design.md) -- why m3l-dev exists, its goals, its approach and its open questions.
- [`docs/assurance-case.md`](docs/assurance-case.md) -- the security assurance case and threat model.

Decision records are kept in the owners' private planning space, not in this repository. [`GOVERNANCE.md`](GOVERNANCE.md) says how they are made.

## License

[MIT](LICENSE).
