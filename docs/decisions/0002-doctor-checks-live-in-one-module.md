# The Doctor checks live in one module

- **Status:** proposed
- **Date:** 2026-12-07

## Context

The `m3l: Doctor` command in VS Code and a CLI are meant to run the same
read-only checks, so CI and the editor give the same answer. `docs/design.md`
left open how the checks reach both. The roadmap named a CLI "such as
`groundwork doctor`", which would put the checks in another repository.

## Options

- **One CommonJS module in this repository, loaded by both.** The checks sit in
  `extension/lib/checks.cjs` with no dependencies and no `vscode` import. The
  extension `require`s it, `bin/m3l-doctor.mjs` `import`s it, and nothing needs
  a build step. It ties the CLI to a clone of m3l-dev until the CLI is packaged.
- **The checks in groundwork, as `groundwork doctor`.** Every repository that
  groundwork set up gets the CLI. But the checks and the extension would live
  in two repositories with two release cycles, and the extension would need a
  copy or a published package to load them.
- **TypeScript with a bundler.** Types and a single bundle for the extension.
  It adds a toolchain, dependencies and a build step to a repository that has
  none of them yet.

## Decision

One CommonJS module in this repository. The checks stay next to the extension
that ships them, in one release, and both entry points run the same code
without a build. The extension maps results to the status bar and the Problems
view through `extension/lib/present.cjs`, which also has no `vscode` import, so
`node --test` covers everything but the thin glue in `extension.cjs`.

## Consequences

The `Doctor` lane in `verify.yml` runs the tests and the CLI on this
repository, so a broken check fails CI before it reaches the editor. Another
repository can run the CLI only from a clone of m3l-dev for now. Revisit this
when the extension is published or when groundwork needs the checks: a
published npm package built from `extension/lib/` would serve both without a
second copy.
