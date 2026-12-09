# m3l-dev: design

The one-page statement of what m3l-dev is for and how it will work. It is written before
the code, by the owner, and it is the first thing a later bootstrap or a new contributor
reads. Keep it short, and change it when a decision changes.

## Context

Tool versions were pinned in three places by hand, and the repository had no `.vscode/` or `.devcontainer/` to say how an editor should be set up. A second member's machine is where drift between machines starts to cost time. `.node-version` pinned only the major version of Node, so it could not stop it. `mise.toml` and `mise.lock` now replace it as the only pin (see [decision 0001](decisions/0001-mise-is-the-only-tool-pin.md)), and the editor files are still to come.

## Goals

- Every machine and CI run the same tools, at exact versions recorded in a committed `mise.lock`.
- Every machine gets the same editor setup: extensions, settings, profile, theme and font.
- The Doctor extension and a CLI run the same read-only checks, so CI and the editor give the same answer.

## Non-goals

- **Nix, devbox or devenv as the default.** They give the strongest reproducibility, but they are hard to learn and fragile on macOS.
- **Volta.** It is no longer maintained.
- **Settings Sync as the mechanism.** It is per user and does not carry extensions into remote windows.
- **Dotfiles.** Tools such as chezmoi stay personal and out of scope.

## Users

- A member setting up a new machine, who gets the same tools and editor setup as everyone else.
- A member on an existing machine, who checks whether their tools or settings have drifted.
- A project maintainer, who runs the same checks in CI as in the editor.

## Approach

Three parts fit together. mise pins the tools: `mise.toml` and a committed `mise.lock` hold exact versions and checksums, and CI installs them with `mise install --locked`. Editor starters in `editor/` (`.vscode/extensions.json` and `settings.json`), the M3L extension pack, a shared VS Code profile and the Atkinson Hyperlegible Mono font, installed by `mise run fonts`, set up the editor the same way for everyone. The profile and the starters also set the M3L Dark colour theme from m3l-themes. The `m3l: Doctor` command compares a machine as it is with what the lock and the starters say: the live tools against `mise.lock`, git commit signing, the recommended extensions, the editor settings, `.editorconfig` and the m3l-design version. It shows the results in the status bar and the Problems view. Its one change is to apply the starter settings a person picks ([decision 0004](decisions/0004-doctor-applies-settings-on-request.md)).

The extension and a CLI run the same checks, so CI and the editor agree. The checks live in one dependency-free module, `extension/lib/checks.cjs`, that both load ([decision 0002](decisions/0002-doctor-checks-live-in-one-module.md)). The tool pin is [decision 0001](decisions/0001-mise-is-the-only-tool-pin.md).

An optional dev container in `.devcontainer/` adds only the mise feature, so a container gets the same Node and pnpm from `mise.lock` as any other machine. It is one per repository ([decision 0003](decisions/0003-dev-container-per-repository.md)).

## Open questions

- **Does a Brewfile cover GUI apps, or stay personal?** Not decided.
- **Does Doctor ever get a fix mode?** For settings only: the extension applies the starter settings a person picks, to the target they pick ([decision 0004](decisions/0004-doctor-applies-settings-on-request.md)). The checks and the CLI still only report.
