---
reviewed: 2026-11-30
---

# Roadmap

What m3l-dev intends to do, and not do, over roughly the next year. It lists what
is still ahead. What has shipped is in the git history and the GitHub releases.
Work that can be closed is a GitHub issue, linked from here. Statements that
stay true until something changes are written here.

## Now

The mise baseline in `mise.toml` and `mise.lock` is on main and held up on a second machine (tracker: M3L-1). The `m3l: Doctor` checks, their CLI in `bin/m3l-doctor.mjs` and the VS Code extension in `extension/` are on main too (tracker: M3L-56), and so are the editor starters, the M3L extension pack, the shared profile and the font task in [`editor/`](editor/README.md) (tracker: M3L-55). Together they make up the first stable release, 1.0.0. Since then the Doctor also reports where the editor settings differ from the starter (tracker: M3L-227), and the extension applies the ones a person picks (tracker: M3L-233).

## Next 12 months

The project means to do these, in this order. None is committed yet, so each is a line here until someone takes it on.

1. **An optional dev container.** The mise feature, a committed feature lockfile, Dependabot for features, and prebuilds where they pay off. `groundwork` would write all of this into new projects. (tracker: M3L-57)

## Known limits

- **`mise run fonts` does not support Windows.** Per-user fonts there also need a registry entry. Install Atkinson Hyperlegible Mono by hand on Windows.

## Unverified

No claim is listed as unverified yet.

## What this project will not do

- **Make Nix, devbox or devenv the default.** They give the strongest reproducibility, but they are hard to learn and fragile on macOS.
- **Use Volta.** It is no longer maintained.
- **Rely on Settings Sync.** It is per user and does not carry extensions into remote windows.
- **Manage dotfiles.** Tools such as chezmoi stay personal and out of scope.
