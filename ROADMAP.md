---
reviewed: 2026-11-30
---

# Roadmap

What m3l-dev intends to do, and not do, over roughly the next year. It lists what
is still ahead. What has shipped is in the git history and the GitHub releases.
Work that can be closed is a GitHub issue, linked from here. Statements that
stay true until something changes are written here.

## Now

The repository is being scaffolded from the organization blueprint. No feature work is under way.

## Next 12 months

The project means to do these, in this order. None is committed yet, so each is a line here until someone takes it on and it becomes an issue.

1. **A mise baseline.** `mise.toml` and a committed `mise.lock`, with `mise install --locked` in CI and exact versions for Node and pnpm. The tool pins in `blueprint/pins.json` may move into mise. (tracker: M3L-54)
2. **Editor files and fonts.** `.vscode/` starters, an `m3l` extension pack, a shared VS Code profile with the m3l theme, and Atkinson Hyperlegible Mono installed by the baseline. (tracker: M3L-55)
3. **The Doctor extension and its CLI.** The `m3l: Doctor` command in VS Code, sharing its checks with a CLI such as `groundwork doctor`, published to the Marketplace and Open VSX. (tracker: M3L-56)
4. **An optional dev container.** The mise feature, a committed feature lockfile, Dependabot for features, and prebuilds where they pay off. `groundwork` would write all of this into new projects. (tracker: M3L-57)

The plan changes if mise does not hold up on a real second machine. The discussion that proposed this project makes that the condition for turning it into an issue.

## Known limits

- **Nothing exists yet.** No tool, file or extension is published, so no member can use any of it today. It stays this way until the first item above ships. (tracker: M3L-114)

## Unverified

- **mise holds up on a real second machine.** The plan above depends on it. On 2026-12-07 the baseline from [#16](https://github.com/monte3l/m3l-dev/pull/16) installed and ran on a clean Ubuntu 24.04 x86_64 machine with mise 2026.12.4 and no manual fixes. A macOS machine and the VS Code check are still open, so the claim stays here. (tracker: M3L-1)

## What this project will not do

- **Make Nix, devbox or devenv the default.** They give the strongest reproducibility, but they are hard to learn and fragile on macOS.
- **Use Volta.** It is no longer maintained.
- **Rely on Settings Sync.** It is per user and does not carry extensions into remote windows.
- **Manage dotfiles.** Tools such as chezmoi stay personal and out of scope.
