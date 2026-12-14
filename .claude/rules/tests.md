---
paths:
  - "tests/**"
  - "tools/fuzz/**"
---

# Testing rules (`tests/**`, `tools/fuzz/**`)

> Loads when you read or edit a test. The full test command is in the table in
> `.claude/CLAUDE.md`.

## This repo

- **Use `node:test` and `node:assert/strict`.** The root run needs no install: no test
  framework dependency in `tests/`.
- **Coverage floor: 80% of lines and 75% of branches** over `bin/**` and `extension/**`.
  The `--test-coverage-include` flags in the command decide what counts, so a new source
  folder needs its own flag.
- **Run one file with `node --test tests/<file>.test.mjs`.** The full run quotes the glob,
  `"tests/*.test.mjs"`.
- **Offline.** No test reaches the network. Code that downloads, such as the font
  installer, is tested by replacing `globalThis.fetch` for one call (see the helper in
  `tests/repo-checks.test.mjs`).
- **fast-check lives only in `tools/fuzz/properties.js`**, with its own lockfile, so the
  root run stays install-free. The example tests in `tests/doctor.test.mjs` need no
  library.
- **Doc parity tests copy files into a temporary folder and change one** (see
  `tests/doc-parity.test.mjs`). Follow that shape instead of editing a real file.

## Tests under the sandbox

Claude Code runs commands in the organization's sandbox, so a test that works in a plain shell
can fail there. Three rules keep them working (tracker: M3L-168):

- A test fixture that makes a git commit passes `-c commit.gpgsign=false`. The sandbox cannot
  reach `~/.gnupg`, so a global `commit.gpgsign` fails the commit.
- A script or test makes temporary files with a template under `$TMPDIR`
  (`mktemp -d "${TMPDIR:-/tmp}/name.XXXXXX"`). On macOS a `mktemp` with no template writes under
  `/var/folders`, which the sandbox refuses.
- Node's built-in `fetch` ignores the proxy and fails with `ENOTFOUND`. Set
  `NODE_USE_ENV_PROXY=1` on the one command that needs the network, never globally, because a
  test's stub server on `127.0.0.1` would then go through the proxy.

How this repository meets them today:

| Rule | Here |
| --- | --- |
| No signing in a fixture commit | No test makes a commit. The Doctor's signing check reads git through a stubbed `run`, so `tests/doctor.test.mjs` and `tools/fuzz/properties.js` never call git |
| Temporary files under `$TMPDIR` | JavaScript uses `mkdtempSync(join(tmpdir(), "name-"))`, and `os.tmpdir()` reads `$TMPDIR`. No script that a test runs calls `mktemp` |
| `NODE_USE_ENV_PROXY=1` only where needed | Not needed: the tests stay offline and replace `globalThis.fetch`. `mise run fonts` downloads for real; on Linux its `fetch` fails with `EAI_AGAIN` as well as `ENOTFOUND` in the sandbox, so set the variable on that one command |

## General

- **Assert the named behaviour, not a proxy**: not `length > 0`, and not merely that the call
  does not throw.
- **A test that claims to guard something must be mutation-tested.** Delete the guard,
  invert the flag, and confirm the test fails.
- **A check whose two sides come from one source can never fail.** Pin one side by hand.
- **Never mock the behaviour the test exists to validate.**
- **Real filesystem only inside a per-test `mkdtemp` folder.**
- **Thread a home directory, an environment or a platform in as a parameter** instead of
  reading it inside the unit (`fontDir(platform, env, home)` in `bin/install-fonts.mjs` is
  the model).
- **Never wait by sleeping** or by counting event-loop turns.
