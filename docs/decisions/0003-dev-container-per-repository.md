# The dev container is per repository and gets its tools from mise

- **Status:** proposed
- **Date:** 2026-12-08

## Context

The roadmap lists an optional dev container (tracker: M3L-57), and the design left one question open: one dev container per repository, or a shared image. A container must not become a second tool pin beside `mise.toml` and `mise.lock` ([decision 0001](0001-mise-is-the-only-tool-pin.md)), and every action a workflow uses must be on the organization's allowlist.

## Options

- **A shared image for every repository.** One image to build, scan and publish, and exact Linux parity everywhere. It needs a registry, a build workflow and an action that is not on the allowlist, and every repository then waits on that image to change a tool.
- **A `.devcontainer/` in each repository.** A few small files per repository, which `groundwork` can write into new projects. Each repository installs the tools its own `mise.toml` and `mise.lock` name, so nothing is pinned twice. Each copy needs Dependabot.
- **No dev container.** Nothing to maintain, but no ready Linux setup for Codespaces or a new contributor.

## Decision

Each repository keeps its own `.devcontainer/`: a `Dockerfile` that pins the base image by digest, a `devcontainer.json` that adds only the mise feature, and a committed `devcontainer-lock.json` with the feature's digest. After the container is created, `mise install --locked` installs Node and pnpm from the lock. Dependabot updates the feature (the `devcontainers` ecosystem) and the base image (the `docker` ecosystem). `bin/check-toolchain-pin.mjs` fails if the container adds a Node or pnpm feature or option, or if a feature has no digest in the lock.

It won because it keeps `mise.lock` the one place tools are pinned and needs no new registry or action.

## Consequences

The container is optional: nothing in CI builds it, and the checks run the same without it. The mise version in `devcontainer.json` follows `min_version` in `mise.toml`, and a test fails when they differ.

Codespaces prebuilds and the `groundwork` template stay open under M3L-57. Prebuilds pay off only once the container takes long to create. Revisit the decision if several repositories need the same system packages beyond what mise installs, which would make a shared image cheaper.
