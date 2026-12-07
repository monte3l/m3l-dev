# mise is the only tool pin

- **Status:** accepted on 2026-12-07, when M3L-1 recorded that mise holds up on a real second machine (Linux x86_64 and an Intel Mac).
- **Date:** 2026-12-02

## Context

Node was pinned in `.node-version` as a major version only (`26`), and six workflows read it through `actions/setup-node`. That pin could not say which patch release a machine or a CI run used, and it said nothing about pnpm or about checksums. The project means to give every member and every CI run the same tools at exact versions, and the plan in `ROADMAP.md` builds on mise to do it.

## Options

- **Keep `.node-version`, make it exact, and let mise read it.** The change is small and workflows stay on `setup-node`. But `setup-node` installs Node without consulting `mise.lock`, so CI would not run the locked tools, and pnpm would need a second pin.
- **`mise.toml` and `mise.lock` as the only pin.** Exact versions and checksums for every tool live in one place, and CI installs them with `mise install --locked`. It costs a rewrite of the workflows and of the pin check, and it makes mise a hard dependency for anyone who runs the checks.

## Decision

`mise.toml` is the only pin, and `mise.lock` records the checksums for Linux and macOS on x64 and arm64. `.node-version` is deleted. Workflows install tools with `jdx/mise-action` and `--locked`. `bin/check-toolchain-pin.mjs` fails if a tool is not exact, is missing from the lock, or has a second pin beside it, such as `.node-version`, `.nvmrc`, `.tool-versions` or a Node version set by number in a workflow.

The Maintenance lanes in `verify.yml` (`node-lts-1` and `node-lts-2`) keep `actions/setup-node` with `lts/-K` aliases. They test other Node lines on purpose, and they are not the pin.

One source of truth won over the smaller change, because the smaller change leaves CI running tools that the lock does not describe.

## Consequences

Every machine and CI run gets the same Node and pnpm, and a change to either shows up as a diff of two files. Anyone running the checks locally needs mise, installed through Homebrew on Apple Silicon or MacPorts on an Intel Mac. A member who changes `mise.toml` must refresh the lock with `mise lock --platform linux-x64,linux-arm64,macos-x64,macos-arm64`, and `mise install --locked` fails until they do.

Dependabot does not yet update `mise.toml`. Watch the first mise release that changes the lockfile format.

Revisit this if M3L-1 shows that mise does not hold up on a second machine, or if a tool the project needs has no checksum in the lock on one of the four platforms.
