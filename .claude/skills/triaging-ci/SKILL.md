---
name: triaging-ci
description: >-
  Diagnose a CI failure via gh CLI: resolve the failing run, fetch logs, map the
  failure to its pipeline step, report root cause plus the exact local repro
  command, and present 3-5 fix options. Use for /triaging-ci, "why did CI fail",
  "CI is failing", "the build is red", "find the root cause of a failing
  build", "debug the CI run", or a specific run ID/URL. GitHub stance: gh CLI.
allowed-tools: Bash(gh run list *) Bash(gh run view *) Bash(git rev-parse --abbrev-ref HEAD)
---

Diagnose why a GitHub Actions CI run failed by fetching its logs via `gh` and
mapping the failure back to the specific pipeline step and root cause, then
present 3–5 solution options for the user to choose from. This skill does not
apply fixes — it ends with options, not actions.

## Steps

### 1 — Resolve the run

If the user provided an explicit run ID or URL, extract the numeric ID from it.

Otherwise, find the most recent failed run on the current branch:

```bash
gh run list --branch $(git rev-parse --abbrev-ref HEAD) \
  --limit 5 \
  --json databaseId,status,conclusion,name,createdAt
```

Pick the most recent entry whose `conclusion` is `"failure"`.

If no failed run exists on the current branch (empty result or all passing), widen
the search to the 10 most recent runs across all branches:

```bash
gh run list --limit 10 \
  --json databaseId,status,conclusion,name,headBranch,createdAt
```

If a failed run exists in the broader search, proceed with that run and note the
branch it came from. If no failed run exists anywhere in the recent history, report
that clearly and stop — there is nothing to triage.

**Zero runs at all (not even queued) is a different problem from a failed
run** — a dropped webhook event, not a code failure. If a push landed but no
run was ever created for its head SHA, first confirm it isn't isolated to
this push — check whether a different, unrelated PR pushed around the same
time shows the identical gap. If so, it's likely a one-off delivery drop,
not a repo config problem; a safe, reversible fix is an empty-commit push
(`git commit -s --allow-empty -m "chore: retrigger CI"`) to fire a fresh event,
rather than auditing Actions permissions or workflow triggers. Offer it as an
option in step 5 instead of running it.

### 2 — Fetch the failing job logs

Pull only the logs from steps that failed:

```bash
gh run view <id> --log-failed
```

If that command returns nothing (the run was cancelled, or all steps are
technically "successful" but a post-step failed), fall back to the full log:

```bash
gh run view <id> --log
```

Do not reproduce the entire log output — find and keep only the region around
the first failure, typically the last 50–100 lines before the run aborted.

### 3 — Map to the pipeline step

Every lane of `verify.yml` is a job of its own, and there is no single local
command for all of them. Match the failing workflow and job
(`gh run view <id>` prints both) to its local reproduction:

| Workflow | Reproduce locally |
| --- | --- |
| `verify.yml`, lane `Docs check` | `node bin/check.mjs` |
| `verify.yml`, lane `Harness grade` | `node bin/check-harness.mjs` (the `claude plugin validate` relay is skipped in CI, so run it locally too) |
| `verify.yml`, lane `Toolchain pin` | `node bin/check-toolchain-pin.mjs` |
| `verify.yml`, lane `Editor files` | `node bin/check-editor-files.mjs`; `--write` rebuilds the derived files |
| `verify.yml`, lane `Lint` | `npm ci --ignore-scripts --prefix tools/lint` once, then `tools/lint/node_modules/.bin/biome lint --error-on-warnings .` |
| `verify.yml`, lane `Doctor` | The test command with the coverage floor from `## Commands` in `.claude/CLAUDE.md`, then `node bin/m3l-doctor.mjs --skip signing` |
| `verify.yml`, lane `Doctor fuzz` | `npm ci --ignore-scripts --prefix tools/fuzz` once, then `node --test tools/fuzz/properties.js` |
| `verify.yml`, lanes `Verify (Node 24, previous LTS)` and `Verify (Node 22, Maintenance LTS)` | On that Node version: `node bin/check.mjs`, `node bin/check-harness.mjs` and `node --test "tests/*.test.mjs"` |
| `verify.yml`, lanes `Toolchain (Linux)` and `Toolchain (macOS)` | `mise install --locked`, then compare `mise exec -- node --version` with `mise config get tools.node`. A failure here is usually `mise.lock` lacking a platform: run `mise lock --platform linux-x64,linux-arm64,macos-x64,macos-arm64` |
| `verify.yml`, job `verify` | Nothing to run: it fails only because a lane above did not succeed, so triage that lane |
| `reuse.yml` | `reuse lint` |
| `commit-lint.yml` | Check the PR title and every commit subject against the pattern in the workflow |
| `dco.yml` | `git commit --amend -s --no-edit` on the failing commit (the log names it) |
| `workflow-lint.yml` | `actionlint` and `zizmor` on `.github/workflows/` |
| `secret-scan.yml` | No local run: read the log or the job summary for the rule, file, line and commit. Report a real secret to the user at once, never in a public comment |
| `scancode.yml`, `scorecard.yml`, `dependency-review.yml` | No local run: read the action's own report in the log |

If this table and `verify.yml` disagree, the workflow is right.

**A `Toolchain (macOS)` job cancelled before its first step is not a code
failure.** GitHub had no macOS runner, and `verify` then fails with it. Confirm
that the job has no steps:

```bash
gh run view <id> --json jobs
```

The option to offer is a re-run of the failed jobs, `gh run rerun <id> --failed`.
Run it only when the user agrees.

### 4 — Report the diagnosis

Output a concise structured report — no prose padding:

```
## CI Triage — Run #<id>

**Failed step:** <step name>
**Reproduce locally:** <exact command, e.g. `node bin/check.mjs`>
**Root cause:** <one sentence>
**Error excerpt:**
<quoted lines from the log — enough to identify the file/rule/test>
**Assessment:** <Real failure | Likely flake — explain why>
```

A "likely flake" is a transient runner issue: network timeout downloading
dependencies, OOM on a large test run, a GitHub-side runner error, or a retry
that would probably pass. Everything else is a real failure requiring a code fix.

### 5 — Present solution options

After the diagnosis, present 3–5 solution options in a separate
`## Solution Options` section so the diagnosis stays readable on its own. For
each option include: a one-line description, the exact command or change
needed, and the main tradeoff. Do not apply any fix — leave the choice to the
user.

If triaging several failed runs in one pass, write the per-run reports to a
file and keep the chat reply to a short summary table — don't paste every
report inline.
